import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AccountToken, AccountTokenType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { createToken, hashToken, TOKEN_LIFETIME_MS } from './token-hash';

const SECOND = 1000;
const HOUR = 60 * 60 * SECOND;
const DAY = 24 * HOUR;
export const RESEND_WAIT_SECONDS = 60;
const PER_ACCOUNT_AND_HOUR = 5;
const PER_ADDRESS_AND_DAY = 5;

/** Too many emails; the answer says how long to wait. */
export class SendLimitException extends HttpException {
  constructor(retryAfter: number) {
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: `Too many emails. Try again in ${formatWait(retryAfter)}.`,
        retryAfter,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

function formatWait(seconds: number) {
  if (seconds <= 120) return `${seconds} seconds`;
  if (seconds <= 2 * 60 * 60) return `${Math.ceil(seconds / 60)} minutes`;
  return `${Math.ceil(seconds / 3600)} hours`;
}

@Injectable()
export class AccountTokensService {
  constructor(private prisma: PrismaService) {}

  /**
   * A new token for one email, which replaces earlier ones of the same type. Throws
   * if too many emails were sent for the account or to the address.
   */
  async issue(type: AccountTokenType, userId: string, email: string): Promise<string> {
    const { token, tokenHash } = createToken();

    await this.prisma.$transaction(async (tx) => {
      // Parallel requests for the same account or address are counted one by one.
      for (const key of [`user:${userId}`, `email:${email}`]) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
      }
      const now = Date.now();
      const retryAfter = Math.max(
        await this.waitFor(tx, { userId }, now, RESEND_WAIT_SECONDS * SECOND, 1),
        await this.waitFor(tx, { userId }, now, HOUR, PER_ACCOUNT_AND_HOUR),
        await this.waitFor(tx, { email }, now, DAY, PER_ADDRESS_AND_DAY),
      );
      if (retryAfter > 0) throw new SendLimitException(retryAfter);

      await this.invalidate(userId, [type], tx);
      await tx.accountToken.create({
        data: { type, tokenHash, userId, email, expiresAt: new Date(now + TOKEN_LIFETIME_MS[type]) },
      });
    });
    return token;
  }

  /**
   * Uses a token up and returns it. It works exactly once, also when requested
   * several times at once. Pass a transaction to undo this if the action fails.
   */
  async consume(
    type: AccountTokenType | AccountTokenType[],
    token: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<AccountToken | null> {
    const tokenHash = hashToken(token);
    const { count } = await db.accountToken.updateMany({
      where: {
        tokenHash,
        type: { in: [type].flat() },
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { usedAt: new Date() },
    });
    return count === 1 ? db.accountToken.findUnique({ where: { tokenHash } }) : null;
  }

  async invalidate(userId: string, types: AccountTokenType[], db: Prisma.TransactionClient = this.prisma) {
    await db.accountToken.updateMany({
      where: { userId, type: { in: types }, usedAt: null },
      data: { usedAt: new Date() },
    });
  }

  /** The token of a link that still works, for example a pending address change. */
  findPending(type: AccountTokenType, userId: string) {
    return this.prisma.accountToken.findFirst({
      where: { type, userId, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Older tokens have expired and no longer count against any limit.
  @Cron(CronExpression.EVERY_HOUR)
  async deleteOld() {
    await this.prisma.accountToken.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 2 * DAY) } },
    });
  }

  /** Seconds until fewer than `limit` emails were sent within the window. */
  private async waitFor(
    db: Prisma.TransactionClient,
    where: Prisma.AccountTokenWhereInput,
    now: number,
    window: number,
    limit: number,
  ) {
    const recent = await db.accountToken.findMany({
      where: { ...where, createdAt: { gt: new Date(now - window) } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { createdAt: true },
    });
    if (recent.length < limit) return 0;
    return Math.ceil((recent[limit - 1].createdAt.getTime() + window - now) / SECOND);
  }
}
