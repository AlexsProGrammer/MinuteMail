import { ConfigService } from '@nestjs/config';
import { ALIAS_GRACE_HOURS_DEFAULT } from '../config/env.schema';

/**
 * What can be done with an alias follows from these two fields alone:
 *
 * - active: receives, readable, extendable
 * - paused: accepts and discards emails, otherwise like active
 * - expired: receives nothing; readable and restorable during the grace period
 * - deleted: nothing; removed by the cleanup
 */
export type AliasState = 'active' | 'paused' | 'expired' | 'deleted';

export const graceMs = (config: ConfigService) =>
  Number(config.get('ALIAS_GRACE_HOURS') ?? ALIAS_GRACE_HOURS_DEFAULT) * 60 * 60 * 1000;

/** Aliases that expired at or before this moment are deleted. */
export const readableSince = (now: Date, grace: number) => new Date(now.getTime() - grace);

export function aliasState(
  { expiresAt, isPaused }: { expiresAt: Date; isPaused?: boolean },
  now: Date,
  grace: number,
): AliasState {
  if (expiresAt > now) return isPaused ? 'paused' : 'active';
  return expiresAt > readableSince(now, grace) ? 'expired' : 'deleted';
}

/** The same as "active or paused", as a query condition. */
export const receivesMail = (now: Date) => ({ expiresAt: { gt: now } });

// A locked account receives nothing either.
export const owner = (open: boolean) => ({ isActive: open });
export const isOpen = (user: { isActive: boolean }) => user.isActive;
