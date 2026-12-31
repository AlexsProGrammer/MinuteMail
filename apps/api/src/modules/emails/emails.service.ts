import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Alias, Email } from '@prisma/client';
import { AliasesService } from '../aliases/aliases.service';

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

  async generateEmlContent(id: string, userId: string): Promise<{ filename: string; content: string }> {
    const email = await this.findOne(id, userId);
    
    // Generate RFC 822 compliant .eml format
    const headers = [
      `From: ${email.sender}`,
      `To: ${email.alias.address}`,
      `Subject: ${email.subject || '(no subject)'}`,
      `Date: ${new Date(email.receivedAt).toUTCString()}`,
      `Content-Type: text/html; charset=utf-8`,
      `MIME-Version: 1.0`,
    ].join('\r\n');

    const body = email.bodyHtml || email.bodyText || '';
    const emlContent = `${headers}\r\n\r\n${body}`;
    
    // Generate filename from subject
    const safeSubject = (email.subject || 'email')
      .replace(/[^a-zA-Z0-9]/g, '_')
      .substring(0, 50);
    const filename = `${safeSubject}_${Date.now()}.eml`;

    return { filename, content: emlContent };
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
