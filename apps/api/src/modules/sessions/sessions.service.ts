import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { Subject } from 'rxjs';
import { RequestUser } from '../../common/request-user';
import { PrismaService } from '../../prisma/prisma.service';

const DAY = 24 * 60 * 60 * 1000;
export const SESSION_LIFETIME_MS = 14 * DAY;
export const IDLE_LIMIT_MS = 3 * DAY;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export interface ActiveSession {
  id: string;
  user: RequestUser;
}

@Injectable()
export class SessionsService {
  /** IDs of sessions that ended, so that their sockets can be disconnected. */
  readonly ended$ = new Subject<string[]>();

  constructor(private prisma: PrismaService) {}

  /** Starts a session and returns its token. Only the hash of the token is stored. */
  async create(userId: string, userAgent?: string, db: Prisma.TransactionClient = this.prisma): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await db.session.create({
      data: {
        tokenHash: hash(token),
        userId,
        expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
        userAgent: userAgent?.slice(0, 200),
      },
    });
    return token;
  }

  /** The session of a token, if it is still valid and its user is active. */
  async find(token: unknown): Promise<ActiveSession | null> {
    if (typeof token !== 'string' || !token) return null;

    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hash(token) },
      include: {
        user: {
          select: { id: true, email: true, isMasterAdmin: true, emailVerified: true, language: true, isActive: true },
        },
      },
    });
    const now = Date.now();
    if (
      !session ||
      !session.user.isActive ||
      session.expiresAt.getTime() <= now ||
      session.lastSeenAt.getTime() <= now - IDLE_LIMIT_MS
    ) {
      return null;
    }

    if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      // updateMany: the session may have been ended in the meantime.
      await this.prisma.session.updateMany({ where: { id: session.id }, data: { lastSeenAt: new Date(now) } });
    }

    const { isActive: _isActive, ...user } = session.user;
    return { id: session.id, user };
  }

  async exists(id: string): Promise<boolean> {
    return (await this.prisma.session.count({ where: { id } })) > 0;
  }

  async revoke(id: string) {
    await this.prisma.session.deleteMany({ where: { id } });
    this.ended$.next([id]);
  }

  /** Closes the connections of sessions that were removed elsewhere. */
  disconnect(ids: string[]) {
    if (ids.length) this.ended$.next(ids);
  }

  /** Also ends logins that still wait for their second factor. */
  async revokeAll(userId: string, exceptId?: string) {
    // First: a login that is being completed holds its row, so this waits for it
    // and the session it creates is ended below.
    await this.prisma.loginChallenge.deleteMany({ where: { userId } });
    await this.end({ userId, id: exceptId ? { not: exceptId } : undefined });
  }

  /** Blocks an account and logs it out everywhere. */
  async lockUser(userId: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { isActive: false } });
    await this.revokeAll(userId);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async deleteExpired() {
    const now = Date.now();
    await this.prisma.loginChallenge.deleteMany({ where: { expiresAt: { lte: new Date(now) } } });
    await this.end({
      OR: [{ expiresAt: { lte: new Date(now) } }, { lastSeenAt: { lte: new Date(now - IDLE_LIMIT_MS) } }],
    });
  }

  private async end(where: NonNullable<Parameters<PrismaService['session']['findMany']>[0]>['where']) {
    const sessions = await this.prisma.session.findMany({ where, select: { id: true } });
    if (sessions.length === 0) return;
    const ids = sessions.map((session) => session.id);
    await this.prisma.session.deleteMany({ where: { id: { in: ids } } });
    this.ended$.next(ids);
  }
}
