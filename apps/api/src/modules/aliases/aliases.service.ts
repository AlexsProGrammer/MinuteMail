import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { Alias, Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { isReservedName } from './reserved-names';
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
   * The alias, if it belongs to the user. Anything else is "not found", so that
   * nobody learns which aliases exist.
   */
  async getOwned(aliasId: string, userId: string): Promise<Alias> {
    // Without an owner to compare with, Prisma would leave the condition out.
    const alias = userId
      ? await this.prisma.alias.findFirst({ where: { id: aliasId, userId } })
      : null;
    if (!alias) throw new NotFoundException('Alias not found');
    return alias;
  }

  /** The alias for its inbox, with whether it takes no further email. */
  async getWithState(aliasId: string, userId: string): Promise<Alias & { isFull: boolean }> {
    const alias = await this.getOwned(aliasId, userId);
    return { ...alias, isFull: await isMailboxFull(this.prisma, alias.id, this.configService) };
  }

  async create(userId: string, customSlug?: string): Promise<Alias> {
    const domain = this.configService.get<string>('DOMAIN');
    let address = '';

    if (customSlug) {
      if (isReservedName(customSlug)) {
        throw new BadRequestException('This name is reserved');
      }

      address = normalizeAddress(`${customSlug}@${domain}`);
      // Check both active aliases and historical UsedAddress table
      const [existingAlias, usedAddress] = await Promise.all([
        this.prisma.alias.findUnique({ where: { address } }),
        this.prisma.usedAddress.findUnique({ where: { address } }),
      ]);

      if (existingAlias || usedAddress) {
        throw new BadRequestException('Alias is already taken or was used before.');
      }
    } else {
      let isUnique = false;
      // Retry loop to ensure uniqueness for random strings
      while (!isUnique) {
        const randomPart = this.generateRandomString(8);
        address = normalizeAddress(`${randomPart}@${domain}`);
        const existing = await this.prisma.alias.findUnique({ where: { address } });
        if (!existing) {
          isUnique = true;
        }
      }
    }

    const expiresAt = new Date(Date.now() + DURATIONS['1hour']);

    // Create alias and record in UsedAddress for historical tracking
    const alias = await this.prisma.alias.create({
      data: {
        address,
        expiresAt,
        userId,
        isActive: true,
        isPaused: false,
      },
    });

    // Track used address for future uniqueness checks
    await this.prisma.usedAddress.create({
      data: { address },
    }).catch(() => {
      // Ignore duplicate - address already tracked
    });

    await this.live.aliasChanged(alias.id);
    return alias;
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

  async findAllWithUnreadCount(userId: string): Promise<(Alias & { unreadCount: number })[]> {
    const aliases = await this.prisma.alias.findMany({
      where: {
        userId,
        isActive: true,
      },
      include: {
        _count: {
          select: {
            emails: {
              where: { isRead: false, ...LIVE_EMAIL },
            },
          },
        },
      },
      orderBy: {
        expiresAt: 'desc',
      },
    });

    return aliases.map((alias) => ({
      ...alias,
      unreadCount: alias._count?.emails ?? 0,
      _count: undefined,
    })) as (Alias & { unreadCount: number })[];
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

    return this.update(id, { expiresAt: extended, isActive: true });
  }

  async togglePause(id: string, userId: string): Promise<Alias> {
    const alias = await this.getOwned(id, userId);
    return this.update(id, { isPaused: !alias.isPaused });
  }

  async delete(id: string, userId: string) {
    await this.getOwned(id, userId);
    return this.update(id, { isActive: false });
  }

  /** Changes the alias and announces its new state. */
  private async update(id: string, data: Prisma.AliasUpdateInput): Promise<Alias> {
    const alias = await this.prisma.alias.update({ where: { id }, data });
    await this.live.aliasChanged(id);
    return alias;
  }
}
