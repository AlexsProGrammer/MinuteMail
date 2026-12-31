import { ConfigService } from '@nestjs/config';
import { Alias, Prisma } from '@prisma/client';
import { aliasState, AliasState, graceMs } from './alias-state';
import { LIVE_EMAIL } from './emails';
import { isMailboxFull } from './mailbox';

/** An alias as every route and live event returns it. */
export interface AliasDto extends Alias {
  state: AliasState;
  unreadCount: number;
  emailCount: number;
  /** Only where one alias is asked for. */
  isFull?: boolean;
}

export interface AliasCounts {
  unreadCount: number;
  emailCount: number;
  isFull?: boolean;
}

export const toAliasDto = (alias: Alias, counts: AliasCounts, config: ConfigService): AliasDto => ({
  ...alias,
  state: aliasState(alias, new Date(), graceMs(config)),
  ...counts,
});

/** One alias with its counts and whether it takes no further email. */
export async function describeAlias(
  db: Pick<Prisma.TransactionClient, 'email'>,
  alias: Alias,
  config: ConfigService,
): Promise<AliasDto> {
  const where = { aliasId: alias.id, ...LIVE_EMAIL };
  const [unreadCount, emailCount, isFull] = await Promise.all([
    db.email.count({ where: { ...where, isRead: false } }),
    db.email.count({ where }),
    isMailboxFull(db, alias.id, config),
  ]);
  return toAliasDto(alias, { unreadCount, emailCount, isFull }, config);
}
