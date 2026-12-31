import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountTokensService, RESEND_WAIT_SECONDS } from '../account-tokens/account-tokens.service';
import { EmailSenderService } from '../email-sender/email-sender.service';
import { SessionsService } from '../sessions/sessions.service';
import { ConfigService } from '@nestjs/config';
import { assertNotOwnAddress } from '../../common/account-rules';
import * as bcrypt from 'bcryptjs';
import { Language } from '../../common/language';

@Injectable()
export class SettingsService {
  constructor(
    private prisma: PrismaService,
    private emailSender: EmailSenderService,
    private sessions: SessionsService,
    private config: ConfigService,
    private tokens: AccountTokensService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        isMasterAdmin: true,
        emailVerified: true,
        language: true,
        createdAt: true,
        totpEnabledAt: true,
        _count: { select: { recoveryCodes: { where: { usedAt: null } } } },
      },
    });

    if (!user) {
      throw new NotFoundException({ code: 'user_not_found' });
    }

    const pending = await this.tokens.findPending('change_email', userId);
    const { totpEnabledAt, _count, ...profile } = user;
    return {
      ...profile,
      pendingEmail: pending?.email ?? null,
      twoFactorEnabled: !!totpEnabledAt,
      twoFactorAvailable: !!this.config.get<string>('ENCRYPTION_KEY'),
      twoFactorRequired: user.isMasterAdmin && !!this.config.get<boolean>('ADMIN_REQUIRE_2FA'),
      recoveryCodesLeft: _count.recoveryCodes,
    };
  }

  async setLanguage(userId: string, language: Language | null) {
    await this.prisma.user.update({ where: { id: userId }, data: { language } });
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string, sessionId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException({ code: 'user_not_found' });
    }

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      throw new ForbiddenException({ code: 'wrong_password' });
    }

    const salt = await bcrypt.genSalt();
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });
    // Links asked for before the change no longer work.
    await this.tokens.invalidate(userId, ['change_email', 'reset_password']);
    // Whoever else is logged in with the old password is logged out.
    await this.sessions.revokeAll(userId, sessionId);

    return {};
  }

  /** Sends a link to the new address. The old one stays until the link is opened. */
  async requestEmailChange(userId: string, newEmail: string, password: string, language: Language) {
    this.emailSender.assertEnabled();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException({ code: 'user_not_found' });
    // Not 401, which the client takes for an ended session.
    if (!(await bcrypt.compare(password, user.password))) {
      throw new ForbiddenException({ code: 'wrong_password' });
    }
    assertNotOwnAddress(newEmail, this.config.get<string>('DOMAIN'));
    if (newEmail === user.email) throw new BadRequestException({ code: 'same_email' });
    if (await this.prisma.user.findUnique({ where: { email: newEmail } })) {
      throw new BadRequestException({ code: 'email_in_use' });
    }

    const token = await this.tokens.issue('change_email', userId, newEmail);
    try {
      await this.emailSender.sendEmailChangeEmail(newEmail, token, language);
    } catch {
      await this.tokens.invalidate(userId, ['change_email']);
      throw new BadRequestException({ code: 'email_not_sent' });
    }
    return { retryAfter: RESEND_WAIT_SECONDS };
  }

  async cancelEmailChange(userId: string) {
    await this.tokens.invalidate(userId, ['change_email']);
  }
}
