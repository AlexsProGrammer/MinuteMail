import { Prisma } from '@prisma/client';

/**
 * Deletes aliases with their emails and originals, and keeps their addresses
 * reserved. Call inside a transaction. Returns what was removed.
 */
export async function removeAliases(tx: Prisma.TransactionClient, where: Prisma.AliasWhereInput) {
  const aliases = await tx.alias.findMany({ where, select: { id: true, address: true, userId: true } });
  if (aliases.length === 0) return [];
  await tx.usedAddress.createMany({
    data: aliases.map(({ address }) => ({ address })),
    skipDuplicates: true,
  });
  // The condition again: an alias that was extended in the meantime survives whole.
  await tx.alias.deleteMany({ where: { AND: [where, { id: { in: aliases.map((alias) => alias.id) } }] } });
  const left = await tx.alias.findMany({
    where: { id: { in: aliases.map((alias) => alias.id) } },
    select: { id: true },
  });
  const survived = new Set(left.map((alias) => alias.id));
  return aliases.filter((alias) => !survived.has(alias.id));
}
