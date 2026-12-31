import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Alias, Email } from '@prisma/client';
import { AliasesService } from '../aliases/aliases.service';

/** For emails received before the original was stored. */
function rebuildEml(email: Email & { alias: Alias }): Buffer {
  // A line break in a value would start a header of the sender's choosing.
  const value = (text: string) => text.replace(/[\r\n]+/g, ' ');
  const headers = [
    `From: ${value(email.sender)}`,
    `To: ${value(email.alias.address)}`,
    `Subject: ${value(email.subject || '(no subject)')}`,
    `Date: ${email.receivedAt.toUTCString()}`,
    'MIME-Version: 1.0',
    `Content-Type: ${email.bodyHtml ? 'text/html' : 'text/plain'}; charset=utf-8`,
    'Content-Transfer-Encoding: 8bit',
  ].join('\r\n');

  return Buffer.from(`${headers}\r\n\r\n${email.bodyHtml || email.bodyText || ''}`);
}

@Injectable()
export class EmailsService {
  constructor(
    private prisma: PrismaService,
    private aliases: AliasesService,
  ) {}

  /** The email with its alias, if the alias belongs to the user. */
  private async getOwned(id: string, userId: string) {
    const email = userId
      ? await this.prisma.email.findFirst({
          where: { id, alias: { userId } },
          include: { alias: true },
        })
      : null;
    if (!email) throw new NotFoundException('Email not found');
    return email;
  }

  async findAllByAlias(aliasId: string, userId: string) {
    await this.aliases.getOwned(aliasId, userId);

    return this.prisma.email.findMany({
      where: { aliasId },
      orderBy: { receivedAt: 'desc' },
      select: {
        id: true,
        sender: true,
        subject: true,
        receivedAt: true,
        sizeBytes: true,
        isRead: true,
      },
    });
  }

  async findOne(id: string, userId: string): Promise<Email & { alias: Alias }> {
    const email = await this.getOwned(id, userId);

    // Auto-mark as read when viewing
    if (!email.isRead) {
      await this.prisma.email.update({
        where: { id },
        data: { isRead: true },
      });
    }

    return email;
  }

  async markRead(id: string, userId: string, isRead: boolean): Promise<Email> {
    await this.getOwned(id, userId);

    return this.prisma.email.update({
      where: { id },
      data: { isRead },
    });
  }

  /** The email as it arrived, or one rebuilt from its parts if that was not kept. */
  async getEml(id: string, userId: string): Promise<{ filename: string; content: Buffer }> {
    // Not findOne(): downloading an email does not mark it as read.
    const email = await this.getOwned(id, userId);
    const source = await this.prisma.emailSource.findUnique({ where: { emailId: id } });

    const safeSubject = (email.subject || 'email')
      .replace(/[^a-zA-Z0-9]/g, '_')
      .substring(0, 50);
    const filename = `${safeSubject}_${Date.now()}.eml`;

    return { filename, content: source ? source.raw : rebuildEml(email) };
  }

  async delete(id: string, userId: string) {
    await this.getOwned(id, userId);
    return this.prisma.email.delete({ where: { id } });
  }

  async deleteMany(ids: string[], userId: string): Promise<{ count: number }> {
    // All or nothing: one foreign or unknown ID deletes nothing.
    const unique = [...new Set(ids)];
    const where = { id: { in: unique }, alias: { userId } };
    if (!userId || (await this.prisma.email.count({ where })) !== unique.length) {
      throw new NotFoundException('Email not found');
    }

    const result = await this.prisma.email.deleteMany({ where });
    return { count: result.count };
  }
}
