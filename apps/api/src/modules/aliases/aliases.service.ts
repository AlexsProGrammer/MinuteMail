import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { Alias, Prisma } from '@prisma/client';
import { AliasDto, describeAlias, toAliasDto } from '../../common/alias-dto';
import { maxAliases } from '../../common/alias-limit';
import { CheckSlugDto } from './dto/check-slug.dto';
import { CreateAliasDto } from './dto/create-alias.dto';
import { randomName } from './random-name';
import { isReservedName } from './reserved-names';
import { aliasState, graceMs, readableSince } from '../../common/alias-state';
import { removeAliases } from '../../common/remove-aliases';
import { normalizeAddress } from '../../common/address';
import { LIVE_EMAIL } from '../../common/emails';
import { RequestUser } from '../../common/request-user';
import { LiveService } from '../live/live.service';
import { EmailSenderService } from '../email-sender/email-sender.service';

const DAY = 24 * 60 * 60 * 1000;
export const MAX_LIFETIME_MS = 90 * DAY;
// Until the account's address is verified.
export const UNVERIFIED_LIFETIME_MS = DAY;

const RANDOM_ATTEMPTS = 5;
export type SlugReason = 'taken' | 'used' | 'reserved' | 'invalid';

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
  async getWithState(aliasId: string, userId: string): Promise<AliasDto> {
    return describeAlias(this.prisma, await this.getOwned(aliasId, userId), this.configService);
  }

  async create(user: RequestUser, { slug, duration = '1hour', note }: CreateAliasDto): Promise<AliasDto> {
    const domain = this.configService.get<string>('DOMAIN');
    if (slug && isReservedName(slug)) {
      throw new BadRequestException('This name is reserved');
    }
    const expiresAt = new Date(Date.now() + Math.min(DURATIONS[duration], this.maxLifetime(user)));

    let alias: Alias | null = null;
    // A random name that is taken is replaced by another one.
    for (let attempt = 0; !alias && attempt < (slug ? 1 : RANDOM_ATTEMPTS); attempt++) {
      const address = normalizeAddress(`${slug || randomName()}@${domain}`);
      alias = await this.reserve(user.id, { address, expiresAt, note: note || null });
    }
    if (!alias) throw new ConflictException('This name is already taken');

    await this.live.aliasChanged(alias.id);
    return toAliasDto(alias, { unreadCount: 0, emailCount: 0, isFull: false }, this.configService);
  }

  /**
   * The new alias, or null if the address is or was in use. Both entries are made
   * together, so that no address is ever in use without being reserved.
   */
  private async reserve(userId: string, data: { address: string; expiresAt: Date; note: string | null }): Promise<Alias | null> {
    const max = maxAliases(this.configService);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Parallel requests of one account wait here, so that none passes the limit.
          await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
          const count = await tx.alias.count({
            where: { userId, expiresAt: { gt: readableSince(new Date(), graceMs(this.configService)) } },
          });
          if (count >= max) {
            throw new ForbiddenException(`You have reached the limit of ${max} addresses. Delete one first.`);
          }
          await tx.usedAddress.create({ data: { address: data.address } });
          return tx.alias.create({ data: { ...data, userId } });
        },
        // Many requests at once queue for the lock.
        { maxWait: 15_000, timeout: 15_000 },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null;
      throw error;
    }
  }

  async checkSlugAvailability(input: string): Promise<{ available: boolean; reason?: SlugReason }> {
    const name = plainToInstance(CheckSlugDto, { slug: input });
    if ((await validate(name)).length > 0) return { available: false, reason: 'invalid' };
    if (isReservedName(name.slug)) return { available: false, reason: 'reserved' };

    const address = normalizeAddress(`${name.slug}@${this.configService.get<string>('DOMAIN')}`);
    const [alias, used] = await Promise.all([
      this.prisma.alias.findUnique({ where: { address } }),
      this.prisma.usedAddress.findUnique({ where: { address } }),
    ]);
    if (alias) return { available: false, reason: 'taken' };
    if (used) return { available: false, reason: 'used' };
    return { available: true };
  }

  /** The aliases that are active or expired but still readable. */
  async findAllWithUnreadCount(userId: string): Promise<AliasDto[]> {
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

    return aliases.map(({ _count, ...alias }) =>
      toAliasDto(alias, { unreadCount: _count.emails, emailCount: total.get(alias.id) ?? 0 }, this.configService),
    );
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

    const maxExpiry = new Date(now.getTime() + this.maxLifetime(user));
    let extended = new Date(currentExpiry.getTime() + durationMs);
    // The limit never shortens an alias.
    if (extended > maxExpiry) extended = maxExpiry > currentExpiry ? maxExpiry : currentExpiry;

    return this.update(id, { expiresAt: extended, lifetimeStartedAt: now });
  }

  /** How far into the future the user's addresses may reach. */
  private maxLifetime(user: RequestUser): number {
    // Without outgoing mail nobody could be verified, so the limit does not apply.
    const limited = this.emailSender.enabled && !user.emailVerified;
    return limited ? UNVERIFIED_LIFETIME_MS : MAX_LIFETIME_MS;
  }

  async setPaused(id: string, userId: string, paused: boolean): Promise<AliasDto> {
    await this.getOwned(id, userId);
    return this.update(id, { isPaused: paused });
  }

  async setNote(id: string, userId: string, note: string): Promise<AliasDto> {
    await this.getOwned(id, userId);
    return this.update(id, { note: note || null });
  }

  /** Deletes the alias with its emails for good. Only the address stays reserved. */
  async delete(id: string, userId: string) {
    await this.getOwned(id, userId);
    await this.prisma.$transaction((tx) => removeAliases(tx, { id }));
    this.live.aliasRemoved(userId, id);
    return { id };
  }

  /** Changes the alias and announces its new state. */
  private async update(id: string, data: Prisma.AliasUpdateInput): Promise<AliasDto> {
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
    return describeAlias(this.prisma, alias, this.configService);
  }
}
