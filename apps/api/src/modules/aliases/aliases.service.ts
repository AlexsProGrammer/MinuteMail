import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { Alias, Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { isReservedName } from './reserved-names';
import { aliasState, graceMs, readableSince } from '../../common/alias-state';
import { removeAliases } from '../../common/remove-aliases';
import { normalizeAddress } from '../../common/address';
import { LIVE_EMAIL } from '../../common/emails';
import { isMailboxFull } from '../../common/mailbox';
import { RequestUser } from '../../common/request-user';
import { LiveService } from '../live/live.service';
import { EmailSenderService } from '../email-sender/email-sender.service';

const DAY = 24 * 60 * 60 * 1000;
export const MAX_LIFETIME_MS = 90 * DAY;
// Until the account's address is verified.
export const UNVERIFIED_LIFETIME_MS = DAY;

// Duration options in milliseconds
const DURATIONS: Record<string, number> = {
  '10min': 10 * 60 * 1000,
  '1hour': 60 * 60 * 1000,
  '1day': 24 * 60 * 60 * 1000,
  '1week': 7 * 24 * 60 * 60 * 1000,
  '1month': 30 * 24 * 60 * 60 * 1000,
};

@Injectable()
export class AliasesService {
  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
    private emailSender: EmailSenderService,
    private live: LiveService,
  ) { }

  private generateRandomString(length: number): string {
    return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
  }

  /**
   * The alias, if it belongs to the user and is not deleted. Anything else is "not
   * found", so that nobody learns which aliases exist.
   */
  async getOwned(aliasId: string, userId: string): Promise<Alias> {
    // Without an owner to compare with, Prisma would leave the condition out.
    const alias = userId
      ? await this.prisma.alias.findFirst({ where: { id: aliasId, userId } })
      : null;
    if (!alias || aliasState(alias, new Date(), graceMs(this.configService)) === 'deleted') {
      throw new NotFoundException('Alias not found');
    }
    return alias;
  }

  /** The alias for its inbox, with whether it takes no further email. */
  async getWithState(aliasId: string, userId: string): Promise<Alias & { isFull: boolean; emailCount: number }> {
    const alias = await this.getOwned(aliasId, userId);
    return {
      ...alias,
      emailCount: await this.prisma.email.count({ where: { aliasId, ...LIVE_EMAIL } }),
      isFull: await isMailboxFull(this.prisma, alias.id, this.configService),
    };
  }

  async create(userId: string, customSlug?: string): Promise<Alias> {
    const domain = this.configService.get<string>('DOMAIN');
    const taken = 'Alias is already taken or was used before.';
    let alias: Alias | null = null;

    if (customSlug) {
      if (isReservedName(customSlug)) {
        throw new BadRequestException('This name is reserved');
      }
      alias = await this.reserve(normalizeAddress(`${customSlug}@${domain}`), userId);
      if (!alias) throw new BadRequestException(taken);
    } else {
      // Until a random address is free.
      while (!alias) {
        alias = await this.reserve(normalizeAddress(`${this.generateRandomString(8)}@${domain}`), userId);
      }
    }

    await this.live.aliasChanged(alias.id);
    return alias;
  }

  /** The new alias, or null if the address is or was in use. */
  private async reserve(address: string, userId: string): Promise<Alias | null> {
    const [alias, used] = await Promise.all([
      this.prisma.alias.findUnique({ where: { address } }),
      this.prisma.usedAddress.findUnique({ where: { address } }),
    ]);
    if (alias || used) return null;

    const expiresAt = new Date(Date.now() + DURATIONS['1hour']);
    try {
      // Together, so that no address is ever in use without being reserved.
      const [, created] = await this.prisma.$transaction([
        this.prisma.usedAddress.create({ data: { address } }),
        this.prisma.alias.create({ data: { address, expiresAt, userId } }),
      ]);
      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null;
      throw error;
    }
  }

  async checkSlugAvailability(slug: string): Promise<{ available: boolean; reason?: string }> {
    if (isReservedName(slug)) {
      return { available: false, reason: 'This name is reserved' };
    }

    const domain = this.configService.get<string>('DOMAIN');
    const address = normalizeAddress(`${slug}@${domain}`);

    const [existingAlias, usedAddress] = await Promise.all([
      this.prisma.alias.findUnique({ where: { address } }),
      this.prisma.usedAddress.findUnique({ where: { address } }),
    ]);

    if (existingAlias) {
      return { available: false, reason: 'Alias is currently in use' };
    }
    if (usedAddress) {
      return { available: false, reason: 'Alias was previously used' };
    }
    return { available: true };
  }

  /** The aliases that are active or expired but still readable. */
  async findAllWithUnreadCount(userId: string): Promise<(Alias & { unreadCount: number; emailCount: number })[]> {
    const aliases = await this.prisma.alias.findMany({
      where: { userId, expiresAt: { gt: readableSince(new Date(), graceMs(this.configService)) } },
      include: {
        _count: { select: { emails: { where: { isRead: false, ...LIVE_EMAIL } } } },
      },
      orderBy: { expiresAt: 'desc' },
    });
    const totals = await this.prisma.email.groupBy({
      by: ['aliasId'],
      where: { aliasId: { in: aliases.map((alias) => alias.id) }, ...LIVE_EMAIL },
      _count: { _all: true },
    });
    const total = new Map(totals.map((row) => [row.aliasId, row._count._all]));

    return aliases.map(({ _count, ...alias }) => ({
      ...alias,
      unreadCount: _count.emails,
      emailCount: total.get(alias.id) ?? 0,
    }));
  }

  async getUnreadCount(id: string, userId: string): Promise<{ unreadCount: number }> {
    await this.getOwned(id, userId);

    const count = await this.prisma.email.count({
      where: { aliasId: id, isRead: false, ...LIVE_EMAIL },
    });

    return { unreadCount: count };
  }

  async extend(id: string, user: RequestUser, duration: string = '1hour') {
    const alias = await this.getOwned(id, user.id);

    const now = new Date();
    const currentExpiry = alias.expiresAt > now ? alias.expiresAt : now;

    // Get duration in ms, default to 1 hour
    const durationMs = DURATIONS[duration] || DURATIONS['1hour'];

    // Without outgoing mail nobody could be verified, so the limit does not apply.
    const limited = this.emailSender.enabled && !user.emailVerified;
    const lifetime = limited ? UNVERIFIED_LIFETIME_MS : MAX_LIFETIME_MS;
    const maxExpiry = new Date(now.getTime() + lifetime);
    let extended = new Date(currentExpiry.getTime() + durationMs);
    // The limit never shortens an alias.
    if (extended > maxExpiry) extended = maxExpiry > currentExpiry ? maxExpiry : currentExpiry;

    return this.update(id, { expiresAt: extended });
  }

  async togglePause(id: string, userId: string): Promise<Alias> {
    const alias = await this.getOwned(id, userId);
    return this.update(id, { isPaused: !alias.isPaused });
  }

  /** Deletes the alias with its emails for good. Only the address stays reserved. */
  async delete(id: string, userId: string) {
    await this.getOwned(id, userId);
    await this.prisma.$transaction((tx) => removeAliases(tx, { id }));
    this.live.aliasRemoved(userId, id);
    return { id };
  }

  /** Changes the alias and announces its new state. */
  private async update(id: string, data: Prisma.AliasUpdateInput): Promise<Alias> {
    let alias: Alias;
    try {
      alias = await this.prisma.alias.update({ where: { id }, data });
    } catch (error) {
      // Removed by the cleanup or another request in the meantime.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Alias not found');
      }
      throw error;
    }
    await this.live.aliasChanged(id);
    return alias;
  }
}
