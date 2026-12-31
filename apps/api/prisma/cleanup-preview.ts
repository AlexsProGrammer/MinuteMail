import { PrismaClient } from '@prisma/client';
import { deletedAliases, oldAccountTokens, oldInvites } from '../src/modules/cleanup/cleanup.queries';

// What the cleanup would remove if it ran now. Changes nothing, prints numbers only.
async function main() {
  const hours = Number(process.env.ALIAS_GRACE_HOURS || 24);
  const now = new Date();
  const prisma = new PrismaClient();
  try {
    const aliases = deletedAliases(now, hours * 60 * 60 * 1000);
    console.log(`Grace period: ${hours} hours. The cleanup would remove:`);
    console.log(`  addresses:     ${await prisma.alias.count({ where: aliases })}`);
    console.log(`  their emails:  ${await prisma.email.count({ where: { alias: aliases } })}`);
    console.log(`  account links: ${await prisma.accountToken.count({ where: oldAccountTokens(now) })}`);
    console.log(`  invites:       ${await prisma.inviteToken.count({ where: oldInvites(now) })}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
