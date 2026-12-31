import { PrismaClient } from '@prisma/client';

async function main() {
  const email = process.argv.slice(2).find((arg) => arg !== '--');
  if (!email) {
    throw new Error('Usage: pnpm --filter api admin:promote <email>');
  }

  const prisma = new PrismaClient();
  try {
    const { count } = await prisma.user.updateMany({
      where: { email: email.trim().toLowerCase() },
      data: { isMasterAdmin: true },
    });
    if (count === 0) {
      throw new Error(`No user with the address ${email}`);
    }
    console.log(`${email} is now an admin.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
