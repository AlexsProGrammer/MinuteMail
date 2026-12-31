import { PrismaClient } from '@prisma/client';
import { createToken, TOKEN_LIFETIME_MS } from '../src/modules/account-tokens/token-hash';

// For installations without outgoing mail: prints a link to hand to the user.
async function main() {
  const email = process.argv.slice(2).find((arg) => arg !== '--')?.trim().toLowerCase();
  if (!email) {
    throw new Error('Usage: pnpm --filter api admin:reset-link <email>');
  }
  const clientUrl = process.env.CLIENT_URL;
  if (!clientUrl) {
    throw new Error('CLIENT_URL is not set.');
  }

  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new Error(`No user with the address ${email}`);
    if (!user.isActive) throw new Error(`The account ${email} is locked.`);

    const { token, tokenHash } = createToken();
    await prisma.$transaction([
      // Older links stop working.
      prisma.accountToken.updateMany({
        where: { userId: user.id, type: 'reset_password', usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.accountToken.create({
        data: {
          type: 'reset_password',
          tokenHash,
          userId: user.id,
          email,
          expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS.reset_password),
        },
      }),
    ]);
    console.log(`Link to set a new password for ${email}, valid once within 1 hour:`);
    console.log(`${clientUrl}/#/reset-password?token=${token}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
