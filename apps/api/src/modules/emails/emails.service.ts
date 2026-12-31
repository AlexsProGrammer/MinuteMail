import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { graceMs, readableSince } from '../../common/alias-state';
import { PassThrough, Readable } from 'stream';
import { ZipFile } from 'yazl';
import { logFailure } from '../../common/log-failure';
import { emlFileName, rebuildEml } from './eml';
import { readAttachments, zipNames } from './attachments';
import { ReadLimiter } from './read-limiter';
import { decodeCursor, encodeCursor } from './cursor';
import { ListEmailsDto, SearchEmailsDto } from './dto/emails.dto';
import { listConditions } from './search';
import { EmailChange, LiveService } from '../live/live.service';
import { LIVE_EMAIL, LIVE_EMAIL_SQL, UNDO_MS } from '../../common/emails';
import { PrismaService } from '../../prisma/prisma.service';
import { Email, Prisma } from '@prisma/client';
import { AliasesService } from '../aliases/aliases.service';

@Injectable()
export class EmailsService {
  private readonly logger = new Logger(EmailsService.name);
  readonly reads = new ReadLimiter();

  constructor(
    private prisma: PrismaService,
    private aliases: AliasesService,
    private live: LiveService,
    private config: ConfigService,
  ) {}

  /** The user's aliases whose emails can still be read. */
  private readableAliases(userId: string) {
    return { userId, expiresAt: { gt: readableSince(new Date(), graceMs(this.config)) } };
  }

  /** The email with its alias, if the alias belongs to the user. */
  private async getOwned(id: string, userId: string) {
    const email = userId
      ? await this.prisma.email.findFirst({
          where: { id, alias: this.readableAliases(userId), ...LIVE_EMAIL },
          include: { alias: true },
        })
      : null;
    if (!email) throw new NotFoundException({ code: 'mail_not_found' });
    return email;
  }

  /** A page of the list, newest first, of what matches the search and the filters. */
  async findAllByAlias(aliasId: string, userId: string, query: ListEmailsDto) {
    await this.aliases.getOwned(aliasId, userId);

    const [page, unreadCount] = await Promise.all([
      this.findPage({ aliasId }, query),
      // Of the whole inbox, whatever is searched for.
      this.prisma.email.count({ where: { aliasId, isRead: false, ...LIVE_EMAIL } }),
    ]);

    return { items: page.items.map(({ alias: _, ...email }) => email), nextCursor: page.nextCursor, unreadCount };
  }

  /** The same across all addresses of the user. */
  async search(userId: string, query: SearchEmailsDto) {
    if (!userId) return { items: [], nextCursor: null };
    const { items, nextCursor } = await this.findPage({ alias: this.readableAliases(userId) }, query);
    return {
      items: items.map(({ alias, ...email }) => ({ ...email, aliasAddress: alias.address })),
      nextCursor,
    };
  }

  private async findPage(scope: Prisma.EmailWhereInput, query: ListEmailsDto) {
    const { cursor, limit } = query;
    const after = cursor ? decodeCursor(cursor) : null;
    const found = await this.prisma.email.findMany({
      where: { ...scope, ...LIVE_EMAIL, AND: listConditions(query, after) },
      orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1, // one more shows whether a further page exists
      select: {
        id: true,
        aliasId: true,
        sender: true,
        subject: true,
        receivedAt: true,
        sizeBytes: true,
        isRead: true,
        code: true,
        alias: { select: { address: true } },
        // Images shown inside the text are not counted.
        _count: { select: { attachments: { where: { isInline: false } } } },
      },
    });

    const items = found
      .slice(0, limit)
      .map(({ _count, ...email }) => ({ ...email, attachmentCount: _count.attachments }));
    const nextCursor = found.length > limit ? encodeCursor(items[items.length - 1]) : null;
    return { items, nextCursor };
  }

  /** The email with its attachments, which counts as read from now on. */
  async findOne(id: string, userId: string) {
    const { alias: _, ...email } = await this.getOwned(id, userId);
    const attachments = await this.listAttachments(id);
    return { ...(email.isRead ? email : await this.setRead(email, userId, true)), attachments };
  }

  /** The files of an email, without those that are shown inside its text. */
  private listAttachments(emailId: string) {
    return this.prisma.attachment.findMany({
      where: { emailId, isInline: false },
      orderBy: { position: 'asc' },
      select: { id: true, position: true, filename: true, contentType: true, sizeBytes: true },
    });
  }

  private async readSource(emailId: string): Promise<Buffer> {
    const source = await this.prisma.emailSource.findUnique({ where: { emailId } });
    if (!source) throw new NotFoundException({ code: 'original_not_kept' });
    return source.raw;
  }

  /** The email as it arrived, for reading. */
  async getSource(id: string, userId: string): Promise<Buffer> {
    await this.getOwned(id, userId);
    return this.readSource(id);
  }

  async getAttachment(id: string, attachmentId: string, userId: string) {
    await this.getOwned(id, userId);
    const attachment = await this.prisma.attachment.findFirst({ where: { id: attachmentId, emailId: id } });
    if (!attachment) throw new NotFoundException({ code: 'attachment_not_found' });
    const [content] = await readAttachments(await this.readSource(id), [attachment.position]);
    if (!content) throw new NotFoundException({ code: 'attachment_not_found' });
    return { filename: attachment.filename, content };
  }

  async getAttachmentZip(id: string, userId: string) {
    const email = await this.getOwned(id, userId);
    const attachments = await this.listAttachments(id);
    if (attachments.length === 0) throw new NotFoundException({ code: 'attachment_not_found' });
    const contents = await readAttachments(
      await this.readSource(id),
      attachments.map((attachment) => attachment.position),
    );

    const zip = new ZipFile();
    zipNames(attachments.map((attachment) => attachment.filename)).forEach((name, index) => {
      if (contents[index]) zip.addBuffer(contents[index], name, { mtime: email.receivedAt });
    });
    zip.end();
    return zip.outputStream as PassThrough;
  }

  async markRead(id: string, userId: string, isRead: boolean): Promise<Email> {
    const { alias: _, ...email } = await this.getOwned(id, userId);
    return email.isRead === isRead ? email : this.setRead(email, userId, isRead);
  }

  /** Stores the read state and announces it. Returns the updated email. */
  private async setRead({ id, aliasId }: Email, userId: string, isRead: boolean) {
    const updated = await this.prisma.email.update({ where: { id }, data: { isRead } });
    this.live.emailsChanged(userId, aliasId, [id], isRead ? 'read' : 'unread');
    await this.live.aliasChanged(aliasId);
    return updated;
  }

  /** The email as it arrived, or one rebuilt from its parts if that was not kept. */
  async getEml(id: string, userId: string): Promise<{ filename: string; content: Buffer }> {
    // Not findOne(): downloading an email does not mark it as read.
    const email = await this.getOwned(id, userId);
    const source = await this.prisma.emailSource.findUnique({ where: { emailId: id } });

    return { filename: emlFileName(email), content: source ? source.raw : rebuildEml(email) };
  }

  /**
   * The user's emails among the IDs as a ZIP of .eml files. It is made while it is
   * sent, one email at a time, so that large ones do not fill the memory.
   */
  async getZip(ids: string[], userId: string): Promise<Readable> {
    const emails = userId
      ? await this.prisma.email.findMany({
          where: { id: { in: ids }, alias: this.readableAliases(userId), ...LIVE_EMAIL },
          orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
          select: { id: true, subject: true, receivedAt: true },
        })
      : [];
    if (emails.length === 0) throw new NotFoundException({ code: 'mail_not_found' });

    const zip = new ZipFile();
    const output = zip.outputStream as PassThrough;
    const taken = new Set<string>();
    for (const email of emails) {
      // Called once the entries before this one are written.
      zip.addReadStreamLazy(emlFileName(email, taken), { mtime: email.receivedAt }, (done) => {
        this.readEml(email.id).then(
          (content) => done(null, Readable.from([content])),
          (error) => {
            logFailure(this.logger, 'Could not add an email to a download', error);
            output.destroy(error);
          },
        );
      });
    }
    zip.end();
    return output;
  }

  private async readEml(id: string): Promise<Buffer> {
    const source = await this.prisma.emailSource.findUnique({ where: { emailId: id } });
    if (source) return source.raw;
    const email = await this.prisma.email.findUnique({ where: { id }, include: { alias: true } });
    // Removed for good while the download ran.
    return email ? rebuildEml(email) : Buffer.alloc(0);
  }

  async delete(id: string, userId: string) {
    const result = await this.deleteMany([id], userId);
    if (result.deletedIds.length === 0) throw new NotFoundException({ code: 'mail_not_found' });
    return result;
  }

  /** Marks the user's emails among the IDs as deleted. Others are skipped. */
  async deleteMany(ids: string[], userId: string): Promise<{ deletedIds: string[] }> {
    const now = new Date();
    const changed = await this.change(ids, userId, now, LIVE_EMAIL_SQL);
    await this.announce(userId, changed, 'deleted');
    return { deletedIds: changed.map((email) => email.id) };
  }

  /** Undoes a deletion, as long as the emails can still be restored. */
  async restore(ids: string[], userId: string): Promise<{ restoredIds: string[] }> {
    const since = new Date(Date.now() - UNDO_MS);
    const changed = await this.change(ids, userId, null, Prisma.sql`e."deletedAt" >= ${since}`);
    await this.announce(userId, changed, 'restored');
    return { restoredIds: changed.map((email) => email.id) };
  }

  private async announce(userId: string, emails: { id: string; aliasId: string }[], change: EmailChange) {
    for (const aliasId of new Set(emails.map((email) => email.aliasId))) {
      const ids = emails.filter((email) => email.aliasId === aliasId).map((email) => email.id);
      this.live.emailsChanged(userId, aliasId, ids, change);
      await this.live.aliasChanged(aliasId);
    }
  }

  /** Sets "deletedAt" in one query that only reaches the user's own emails. */
  private async change(ids: string[], userId: string, deletedAt: Date | null, condition: Prisma.Sql) {
    if (!userId || ids.length === 0) return [];
    return this.prisma.$queryRaw<{ id: string; aliasId: string }[]>`
      UPDATE "Email" e SET "deletedAt" = ${deletedAt}::timestamp, "updatedAt" = ${new Date()}::timestamp
      FROM "Alias" a
      WHERE a."id" = e."aliasId" AND a."userId" = ${userId}
        AND a."expiresAt" > ${readableSince(new Date(), graceMs(this.config))}::timestamp
        AND e."id" IN (${Prisma.join(ids)}) AND ${condition}
      RETURNING e."id", e."aliasId"`;
  }
}
