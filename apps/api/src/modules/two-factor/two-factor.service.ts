import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { hashToken } from '../account-tokens/token-hash';
import { LoginLimiter } from '../rate-limit/login-limiter.service';
import { SessionsService } from '../sessions/sessions.service';
import {
  hashRecoveryCode,
  isTotpCode,
  newRecoveryCode,
  newSecret,
  otpUri,
  RECOVERY_CODE_COUNT,
  totpStep,
} from './codes';
import { decrypt, encrypt } from './secret-box';

export const CHALLENGE_LIFETIME_MS = 5 * 60 * 1000;
const CHALLENGE_ATTEMPTS = 5;
const SETUP_LIFETIME_MS = 10 * 60 * 1000;

const expired = () => new UnauthorizedException({ code: 'challenge_expired' });
// Not 401, which the client takes for an ended session.
const wrongCode = () => new ForbiddenException({ code: 'wrong_code' });

@Injectable()
export class TwoFactorService {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionsService,
    private limiter: LoginLimiter,
    private config: ConfigService,
  ) {}

  /** Starts the preliminary session of a login and returns its token. */
  async startChallenge(userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.prisma.loginChallenge.create({
      data: { tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + CHALLENGE_LIFETIME_MS) },
    });
    return token;
  }

  /** Turns a preliminary session and a valid code into a session. */
  async completeChallenge(token: unknown, code: string, userAgent?: string) {
    if (typeof token !== 'string' || !token) throw expired();
    const challenge = await this.prisma.loginChallenge.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!challenge) throw expired();

    // Counted before the code is checked, so that parallel attempts cannot exceed the limit.
    const { count } = await this.prisma.loginChallenge.updateMany({
      where: { id: challenge.id, attempts: { lt: CHALLENGE_ATTEMPTS }, expiresAt: { gt: new Date() } },
      data: { attempts: { increment: 1 } },
    });
    if (count !== 1) throw expired();
    const { userId } = challenge;
    await this.limiter.attemptCode(userId);

    const result = await this.prisma.$transaction(async (tx) => {
      // Only one request gets a session out of a challenge. A wrong code rolls this back.
      if ((await tx.loginChallenge.deleteMany({ where: { id: challenge.id } })).count !== 1) throw expired();
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, isMasterAdmin: true, emailVerified: true, language: true, isActive: true },
      });
      if (!user?.isActive) throw expired();
      if (!(await this.useCode(userId, code, tx))) throw wrongCode();
      const { isActive: _isActive, ...rest } = user;
      return { token: await this.sessions.create(userId, userAgent, tx), user: rest };
    });
    await this.limiter.codeSucceeded(userId);
    return result;
  }

  /** A new secret, which counts once a code of it is confirmed. */
  async setup(userId: string, password: string) {
    const key = this.key();
    const user = await this.withPassword(userId, password);
    const secret = newSecret();
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, totpEnabledAt: null },
      data: { totpPendingSecret: encrypt(secret, key, userId), totpPendingAt: new Date() },
    });
    if (count !== 1) throw new BadRequestException({ code: 'two_factor_enabled' });
    return { secret, uri: otpUri(secret, user.email) };
  }

  /** Switches it on and returns the recovery codes, which are shown this once. */
  async enable(userId: string, code: string, sessionId: string) {
    const key = this.key();
    const user = await this.find(userId);
    if (user.totpEnabledAt) throw new BadRequestException({ code: 'two_factor_enabled' });
    const pending = user.totpPendingSecret;
    if (!pending || user.totpPendingAt.getTime() <= Date.now() - SETUP_LIFETIME_MS) {
      throw new BadRequestException({ code: 'two_factor_setup_expired' });
    }
    const step = totpStep(decrypt(pending, key, userId), code.replace(/\s/g, ''));
    if (step === null) throw wrongCode();

    const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: userId, totpEnabledAt: null, totpPendingSecret: pending },
        data: {
          totpSecret: pending,
          totpEnabledAt: new Date(),
          // The code of the setup does not work again for a login.
          totpLastStep: step,
          totpPendingSecret: null,
          totpPendingAt: null,
        },
      });
      if (count !== 1) throw new BadRequestException({ code: 'two_factor_setup_expired' });
      await tx.recoveryCode.deleteMany({ where: { userId } });
      await tx.recoveryCode.createMany({
        data: recoveryCodes.map((value) => ({ userId, codeHash: hashRecoveryCode(value) })),
      });
    });
    // Other logins were made with the password alone.
    await this.sessions.revokeAll(userId, sessionId);
    return { recoveryCodes };
  }

  /** Needs the password and a second factor, so that a stolen session is not enough. */
  async disable(userId: string, password: string, code: string) {
    const user = await this.withPassword(userId, password);
    if (!user.totpEnabledAt) throw new BadRequestException({ code: 'two_factor_not_enabled' });
    await this.limiter.attemptCode(userId);
    await this.prisma.$transaction(async (tx) => {
      if (!(await this.useCode(userId, code, tx))) throw wrongCode();
      await tx.user.update({
        where: { id: userId },
        data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, totpPendingSecret: null, totpPendingAt: null },
      });
      await tx.recoveryCode.deleteMany({ where: { userId } });
      await tx.loginChallenge.deleteMany({ where: { userId } });
    });
    await this.limiter.codeSucceeded(userId);
  }

  /** Uses a code up: true once for each, also when sent several times at once. */
  private async useCode(userId: string, input: string, db: Prisma.TransactionClient): Promise<boolean> {
    const code = input.replace(/\s/g, '');
    if (!isTotpCode(code)) {
      // Needs no key, so recovery codes still work if ENCRYPTION_KEY is lost.
      const { count } = await db.recoveryCode.updateMany({
        where: { userId, codeHash: hashRecoveryCode(code), usedAt: null },
        data: { usedAt: new Date() },
      });
      return count === 1;
    }

    const key = this.key();
    const user = await db.user.findUnique({ where: { id: userId }, select: { totpSecret: true } });
    if (!user?.totpSecret) return false;
    const step = totpStep(decrypt(user.totpSecret, key, userId), code);
    if (step === null) return false;
    const { count } = await db.user.updateMany({
      where: { id: userId, totpSecret: user.totpSecret, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    });
    return count === 1;
  }

  private key(): string {
    const key = this.config.get<string>('ENCRYPTION_KEY');
    if (!key) throw new BadRequestException({ code: 'two_factor_unavailable' });
    return key;
  }

  private async find(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException({ code: 'user_not_found' });
    return user;
  }

  private async withPassword(userId: string, password: string) {
    const user = await this.find(userId);
    if (!(await bcrypt.compare(password, user.password))) {
      throw new ForbiddenException({ code: 'wrong_password' });
    }
    return user;
  }
}
