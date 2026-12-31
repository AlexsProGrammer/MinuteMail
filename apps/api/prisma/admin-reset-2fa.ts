import { PrismaClient } from '@prisma/client';

// For a user who lost the authenticator app and the recovery codes.
async function main() {
  const email = process.argv.slice(2).find((arg) => arg !== '--')?.trim().toLowerCase();
  if (!email) {
    throw new Error('Usage: pnpm --filter api admin:reset-2fa <email>');
  }

  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new Error(`No user with the address ${email}`);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, totpPendingSecret: null, totpPendingAt: null },
      }),
      prisma.recoveryCode.deleteMany({ where: { userId: user.id } }),
      prisma.loginChallenge.deleteMany({ where: { userId: user.id } }),
      // Whoever is logged in may be the reason for the reset.
      prisma.session.deleteMany({ where: { userId: user.id } }),
    ]);
    console.log(`Two-factor login is off for ${email}, and the account is logged out everywhere.`);
    console.log('The password alone logs in now. Set up two-factor login again in the settings.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
