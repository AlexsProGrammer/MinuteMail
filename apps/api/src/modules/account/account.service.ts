import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { PassThrough, Readable } from 'stream';
import { ZipFile } from 'yazl';
import { aliasState, graceMs, readableSince } from '../../common/alias-state';
import { LIVE_EMAIL } from '../../common/emails';
import { logFailure } from '../../common/log-failure';
import { removeAliases } from '../../common/remove-aliases';
import { PrismaService } from '../../prisma/prisma.service';
import { emlFileName, rebuildEml } from '../emails/eml';
import { LiveService } from '../live/live.service';
import { SessionsService } from '../sessions/sessions.service';

const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2));

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private prisma: PrismaService,
    private sessions: SessionsService,
    private live: LiveService,
    private config: ConfigService,
  ) {}

  async removeOwn(userId: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException({ code: 'user_not_found' });
    // Not 401, which the client takes for an ended session.
    if (!(await bcrypt.compare(password, user.password))) {
      throw new ForbiddenException({ code: 'wrong_password' });
    }
    await this.remove(userId, userId);
  }

  /** Deletes everything about an account. Only its addresses stay reserved. */
  async remove(userId: string, actorId: string) {
    const { sessionIds, aliases } = await this.prisma.$transaction(
      async (tx) => {
        // The same lock as changes of accounts, so that two admins cannot both go.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('admin-users'))`;
        if (actorId !== userId) {
          const actor = await tx.user.findUnique({ where: { id: actorId } });
          if (!actor?.isMasterAdmin || !actor.isActive) {
            throw new ForbiddenException({ code: 'admin_required' });
          }
        }
        const user = await tx.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException({ code: 'user_not_found' });
        if (
          user.isMasterAdmin &&
          (await tx.user.count({ where: { isMasterAdmin: true, isActive: true, id: { not: userId } } })) === 0
        ) {
          throw new BadRequestException({ code: 'last_admin' });
        }

        const sessions = await tx.session.findMany({ where: { userId }, select: { id: true } });
        const aliases = await removeAliases(tx, { userId });
        // Invites for this address go; an open one would otherwise lose its restriction.
        await tx.inviteToken.deleteMany({ where: { email: user.email, usedAt: null } });
        await tx.inviteToken.updateMany({ where: { createdBy: userId }, data: { createdBy: null } });
        await tx.inviteToken.updateMany({ where: { usedByUserId: userId }, data: { usedByUserId: null, email: null } });
        await tx.inviteToken.updateMany({ where: { email: user.email }, data: { email: null } });
        // Sessions and account links follow through the database.
        await tx.user.delete({ where: { id: userId } });
        return { sessionIds: sessions.map((session) => session.id), aliases };
      },
      { timeout: 60_000 },
    );

    for (const alias of aliases) this.live.aliasRemoved(userId, alias.id);
    this.sessions.disconnect(sessionIds);
    this.logger.log(`Deleted an account with ${aliases.length} aliases.`);
  }

  /**
   * Everything about the account as a ZIP: account.json, aliases.json and the emails
   * as .eml in a folder per alias. Made while it is sent, one email at a time.
   */
  async export(userId: string): Promise<Readable> {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        isMasterAdmin: true,
        emailVerified: true,
        language: true,
        createdAt: true,
        updatedAt: true,
        // Since when two-factor login is on. Never the secret or the codes.
        totpEnabledAt: true,
        sessions: { select: { createdAt: true, lastSeenAt: true, expiresAt: true, userAgent: true } },
        accountTokens: { select: { type: true, email: true, createdAt: true, expiresAt: true, usedAt: true } },
      },
    });
    if (!account) throw new NotFoundException({ code: 'user_not_found' });

    const now = new Date();
    const grace = graceMs(this.config);
    const aliases = await this.prisma.alias.findMany({
      where: { userId, expiresAt: { gt: readableSince(now, grace) } },
      orderBy: { createdAt: 'asc' },
      include: {
        emails: {
          where: LIVE_EMAIL,
          orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
          select: { id: true, subject: true, receivedAt: true },
        },
      },
    });

    const zip = new ZipFile();
    const output = zip.outputStream as PassThrough;
    zip.addBuffer(json(account), 'account.json');
    zip.addBuffer(
      json(
        aliases.map((alias) => ({
          address: alias.address,
          note: alias.note,
          createdAt: alias.createdAt,
          expiresAt: alias.expiresAt,
          state: aliasState(alias, now, grace),
          emails: alias.emails.length,
        })),
      ),
      'aliases.json',
    );

    for (const alias of aliases) {
      const taken = new Set<string>();
      for (const email of alias.emails) {
        const name = `${alias.address}/${emlFileName(email, taken)}`;
        zip.addReadStreamLazy(name, { mtime: email.receivedAt }, (done) => {
          this.readEml(email.id).then(
            (content) => done(null, Readable.from([content])),
            (error) => {
              logFailure(this.logger, 'Could not add an email to an export', error);
              output.destroy(error);
            },
          );
        });
      }
    }
    zip.end();
    return output;
  }

  private async readEml(id: string): Promise<Buffer> {
    const source = await this.prisma.emailSource.findUnique({ where: { emailId: id } });
    if (source) return source.raw;
    const email = await this.prisma.email.findUnique({ where: { id }, include: { alias: true } });
    // Removed for good while the export ran.
    return email ? rebuildEml(email) : Buffer.alloc(0);
  }
}
