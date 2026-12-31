import { PrismaClient } from '@prisma/client';
import { parseEmail } from '../src/modules/emails/attachments';

// Lists the attachments of emails that were stored before this was done on arrival.
// Can be run again; emails that have their attachments are left alone.
async function main() {
  const prisma = new PrismaClient();
  let after = '';
  let emails = 0;
  let files = 0;
  let failed = 0;
  try {
    for (;;) {
      // One at a time: an original can be large.
      const source = await prisma.emailSource.findFirst({
        where: { emailId: { gt: after }, email: { attachments: { none: {} } } },
        orderBy: { emailId: 'asc' },
      });
      if (!source) break;
      after = source.emailId;
      try {
        const { attachments } = await parseEmail(source.raw);
        if (attachments.length === 0) continue;
        await prisma.attachment.createMany({
          data: attachments.map((attachment) => ({ ...attachment, emailId: source.emailId })),
          skipDuplicates: true,
        });
        emails++;
        files += attachments.length;
      } catch {
        failed++;
      }
    }
    console.log(`Added ${files} attachments of ${emails} emails.`);
    if (failed) console.log(`Could not read ${failed} emails.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
