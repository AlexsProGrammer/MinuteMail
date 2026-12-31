import { Prisma } from '@prisma/client';
import { readableSince } from '../../common/alias-state';

const DAY = 24 * 60 * 60 * 1000;
/** How long used or expired account links and invites are kept. */
export const TOKEN_KEEP_DAYS = 7;
export const INVITE_KEEP_DAYS = 30;

const before = (now: Date, days: number) => new Date(now.getTime() - days * DAY);

// Shared by the cleanup and its preview, so that both mean the same.

export const deletedAliases = (now: Date, grace: number): Prisma.AliasWhereInput => ({
  expiresAt: { lte: readableSince(now, grace) },
});

export const oldAccountTokens = (now: Date): Prisma.AccountTokenWhereInput => ({
  OR: [{ usedAt: { lt: before(now, TOKEN_KEEP_DAYS) } }, { expiresAt: { lt: before(now, TOKEN_KEEP_DAYS) } }],
});

export const oldInvites = (now: Date): Prisma.InviteTokenWhereInput => ({
  OR: [{ usedAt: { lt: before(now, INVITE_KEEP_DAYS) } }, { expiresAt: { lt: before(now, INVITE_KEEP_DAYS) } }],
});
