import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { LIVE_EMAIL } from './emails';
import { MAIL_DEFAULTS } from '../config/env.schema';

/**
 * Whether the alias takes no further email. The limits are checked before storing,
 * so a mailbox can end up to one email above the size limit.
 */
export async function isMailboxFull(
  db: Pick<Prisma.TransactionClient, 'email'>,
  aliasId: string,
  config: ConfigService,
): Promise<boolean> {
  const limit = (key: keyof typeof MAIL_DEFAULTS) => Number(config.get(key) ?? MAIL_DEFAULTS[key]);
  const where = { aliasId, ...LIVE_EMAIL };
  if ((await db.email.count({ where })) >= limit('ALIAS_MAX_EMAILS')) return true;
  const { _sum } = await db.email.aggregate({ where, _sum: { sizeBytes: true } });
  return (_sum.sizeBytes ?? 0) >= limit('ALIAS_MAX_BYTES');
}
