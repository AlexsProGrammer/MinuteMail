import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountTokensService } from '../account-tokens/account-tokens.service';
import { PasswordResetService } from '../auth/password-reset.service';
import { EmailSenderService } from '../email-sender/email-sender.service';
import { RedisService } from '../redis/redis.service';
import { SessionsService } from '../sessions/sessions.service';
import { check } from '../status/check';
import { AccountService } from '../account/account.service';
import { ListUsersDto, UpdateUserDto } from './admin.dto';
import { LIVE_EMAIL, LIVE_EMAIL_SQL } from '../../common/emails';

// What an admin sees of an account. Never anything about the content of emails.
const USER_FIELDS = {
  id: true,
  email: true,
  isActive: true,
  isMasterAdmin: true,
  emailVerified: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type AccountUser = Prisma.UserGetPayload<{ select: typeof USER_FIELDS }>;

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private sessions: SessionsService,
    private tokens: AccountTokensService,
    private passwordReset: PasswordResetService,
    private emailSender: EmailSenderService,
    private account: AccountService,
  ) {}

  async deleteUser(actorId: string, id: string) {
    if (id === actorId) throw new BadRequestException({ code: 'delete_self_in_settings' });
    await this.account.remove(id, actorId);
  }

  async listUsers({ search, page, pageSize }: ListUsersDto) {
    const where: Prisma.UserWhereInput = search
      ? { email: { contains: search.trim().toLowerCase() } }
      : {};
    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: USER_FIELDS,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: await this.withUsage(users), total, page, pageSize };
  }

  async updateUser(actorId: string, id: string, { isActive, isMasterAdmin }: UpdateUserDto) {
    const removesAccess = isActive === false || isMasterAdmin === false;
    if (id === actorId && removesAccess) {
      throw new BadRequestException({ code: 'cannot_change_self' });
    }

    const user = await this.prisma.$transaction(async (tx) => {
      // One change of accounts at a time. Whoever makes it must still be an active
      // admin, and cannot remove themselves, so one active admin always remains.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('admin-users'))`;
      const actor = await tx.user.findUnique({ where: { id: actorId } });
      if (!actor?.isMasterAdmin || !actor.isActive) {
        throw new ForbiddenException({ code: 'admin_required' });
      }
      if (!(await tx.user.findUnique({ where: { id } }))) {
        throw new NotFoundException({ code: 'user_not_found' });
      }
      return tx.user.update({ where: { id }, data: { isActive, isMasterAdmin }, select: USER_FIELDS });
    });

    if (isActive === false) {
      await this.tokens.invalidate(id, ['verify_email', 'change_email', 'reset_password']);
      await this.sessions.revokeAll(id);
    }
    return (await this.withUsage([user]))[0];
  }

  async endSessions(id: string) {
    await this.find(id);
    await this.sessions.revokeAll(id);
  }

  async sendResetLink(id: string, acceptLanguage?: string) {
    this.emailSender.assertEnabled();
    const user = await this.find(id);
    if (!user.isActive) throw new BadRequestException({ code: 'account_locked' });
    await this.passwordReset.send(user.email, acceptLanguage).catch((error) => {
      if (error.status) throw error;
      throw new BadRequestException({ code: 'email_not_sent' });
    });
  }

  async overview() {
    const [users, lockedUsers, admins, aliases, emails, openInvites, database, redis] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: false } }),
      this.prisma.user.count({ where: { isMasterAdmin: true, isActive: true } }),
      this.prisma.alias.count({ where: { expiresAt: { gt: new Date() } } }),
      this.prisma.email.aggregate({ where: LIVE_EMAIL, _count: true, _sum: { sizeBytes: true } }),
      this.prisma.inviteToken.count({ where: { usedAt: null, expiresAt: { gt: new Date() } } }),
      check(() => this.prisma.$queryRaw`SELECT 1`),
      check(() => this.redis.getClient().ping()),
    ]);
    return {
      users,
      lockedUsers,
      admins,
      aliases,
      emails: emails._count,
      storageBytes: emails._sum.sizeBytes ?? 0,
      openInvites,
      services: { database, redis, outgoingMail: this.emailSender.enabled },
    };
  }

  private async find(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException({ code: 'user_not_found' });
    return user;
  }

  /** Adds the number of aliases and emails and the storage each account uses. */
  private async withUsage(users: AccountUser[]) {
    if (users.length === 0) return [];
    const rows = await this.prisma.$queryRaw<
      { userId: string; aliasCount: number; emailCount: number; storageBytes: number }[]
    >`
      SELECT a."userId",
             (count(DISTINCT a."id") FILTER (WHERE a."expiresAt" > ${new Date()}))::int AS "aliasCount",
             count(e."id")::int AS "emailCount",
             coalesce(sum(e."sizeBytes"), 0)::float8 AS "storageBytes"
      FROM "Alias" a LEFT JOIN "Email" e ON e."aliasId" = a."id" AND ${LIVE_EMAIL_SQL}
      WHERE a."userId" IN (${Prisma.join(users.map((user) => user.id))})
      GROUP BY a."userId"`;
    const usage = new Map(rows.map(({ userId, ...counts }) => [userId, counts]));
    return users.map((user) => ({
      ...user,
      ...(usage.get(user.id) ?? { aliasCount: 0, emailCount: 0, storageBytes: 0 }),
    }));
  }
}
