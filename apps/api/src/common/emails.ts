import { Prisma } from '@prisma/client';

/** How long a deleted email is kept, so that deleting can be undone. */
export const UNDO_MS = 10 * 60 * 1000;

/**
 * The emails that exist for the user. Every query on emails uses this condition,
 * apart from the ones that undo a deletion or remove emails for good.
 */
export const LIVE_EMAIL = { deletedAt: null } satisfies Prisma.EmailWhereInput;

/** The same for raw queries, on a table named "e". */
export const LIVE_EMAIL_SQL = Prisma.sql`e."deletedAt" IS NULL`;
