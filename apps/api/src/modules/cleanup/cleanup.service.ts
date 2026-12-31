import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { randomUUID } from 'crypto';
import { graceMs } from '../../common/alias-state';
import { UNDO_MS } from '../../common/emails';
import { logFailure } from '../../common/log-failure';
import { removeAliases } from '../../common/remove-aliases';
import { PrismaService } from '../../prisma/prisma.service';
import { LiveService } from '../live/live.service';
import { RedisService } from '../redis/redis.service';
import { deletedAliases, oldAccountTokens, oldInvites } from './cleanup.queries';

export const ALIAS_BATCH = 100;
const LOCK_MS = 10 * 60 * 1000;
// Only the holder may release it: the lock may have run out and belong to another.
const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0`;

@Injectable()
export class CleanupService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CleanupService.name);

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private config: ConfigService,
    private live: LiveService,
  ) {}

  private get enabled() {
    return this.config.get<boolean>('CLEANUP_ENABLED') === true;
  }

  onApplicationBootstrap() {
    this.remind();
  }

  @Cron(CronExpression.EVERY_DAY_AT_NOON)
  remind() {
    if (this.enabled) return;
    this.logger.warn(
      'The cleanup is off: expired addresses and their emails stay in the database. ' +
        'Back up, run "cleanup:preview", then set CLEANUP_ENABLED=true.',
    );
  }

  /** Removes the aliases whose grace period is over. Returns how many. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async removeExpiredAliases(now = new Date()): Promise<number> {
    if (!this.enabled) return 0;
    return this.locked('aliases', async () => {
      const where = deletedAliases(now, graceMs(this.config));
      let total = 0;
      for (;;) {
        const batch = await this.prisma.alias.findMany({ where, select: { id: true }, take: ALIAS_BATCH });
        if (batch.length === 0) break;
        const removed = await this.prisma.$transaction((tx) =>
          removeAliases(tx, { AND: [where, { id: { in: batch.map((alias) => alias.id) } }] }),
        );
        for (const alias of removed) this.live.aliasRemoved(alias.userId, alias.id);
        total += removed.length;
        if (batch.length < ALIAS_BATCH) break;
      }
      if (total) this.logger.log(`Removed ${total} expired aliases.`);
      return total;
    });
  }

  @Cron(CronExpression.EVERY_HOUR)
  async removeOldTokens(now = new Date()): Promise<void> {
    await this.locked('tokens', async () => {
      // Account links were always removed; invites only with the consent.
      const tokens = await this.prisma.accountToken.deleteMany({ where: oldAccountTokens(now) });
      const invites = this.enabled
        ? await this.prisma.inviteToken.deleteMany({ where: oldInvites(now) })
        : { count: 0 };
      if (tokens.count || invites.count) {
        this.logger.log(`Removed ${tokens.count} account links and ${invites.count} invites.`);
      }
      return tokens.count + invites.count;
    });
  }

  // Emails deleted by their owner, once they can no longer be restored.
  // The original goes with them.
  @Cron(CronExpression.EVERY_MINUTE)
  async handleDeletedEmails() {
    const result = await this.prisma.email.deleteMany({
      where: { deletedAt: { lt: new Date(Date.now() - UNDO_MS) } },
    });
    if (result.count) this.logger.log(`Removed ${result.count} deleted emails.`);
  }

  /** Runs the job unless another instance is at it. Returns its count, or 0. */
  private async locked(job: string, run: () => Promise<number>): Promise<number> {
    const key = `cleanup:${job}`;
    const token = randomUUID();
    try {
      const redis = this.redis.getReadyClient();
      if (!(await redis.set(key, token, 'PX', LOCK_MS, 'NX'))) return 0;
      try {
        return await run();
      } finally {
        await redis.eval(RELEASE, 1, key, token);
      }
    } catch (error) {
      logFailure(this.logger, `The cleanup of ${job} failed`, error);
      return 0;
    }
  }
}
