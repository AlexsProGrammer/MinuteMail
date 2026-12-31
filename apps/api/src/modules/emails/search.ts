import { Prisma } from '@prisma/client';
import { Position } from './cursor';
import { ListEmailsDto } from './dto/emails.dto';

/** "%", "_" and "\\" are meant as they are written, not as wildcards of ILIKE. */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/** The conditions of the search and the filters, and of the place in the list. */
export function listConditions(
  { q, unread, hasAttachments }: ListEmailsDto,
  after: Position | null,
): Prisma.EmailWhereInput[] {
  const conditions: Prisma.EmailWhereInput[] = [];
  if (q) {
    const contains = { contains: escapeLike(q), mode: 'insensitive' as const };
    conditions.push({ OR: [{ sender: contains }, { subject: contains }, { bodyText: contains }] });
  }
  if (unread === 'true') conditions.push({ isRead: false });
  // Images shown inside the text are not counted.
  if (hasAttachments === 'true') conditions.push({ attachments: { some: { isInline: false } } });
  // Emails can arrive in the same millisecond: the ID decides between them.
  if (after) {
    conditions.push({
      OR: [{ receivedAt: { lt: after.receivedAt } }, { receivedAt: after.receivedAt, id: { lt: after.id } }],
    });
  }
  return conditions;
}
