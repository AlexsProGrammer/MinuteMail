import { Alias, Email } from '@prisma/client';

/** For emails received before the original was stored. */
export function rebuildEml(email: Email & { alias: Alias }): Buffer {
  // A line break in a value would start a header of the sender's choosing.
  const value = (text: string) => text.replace(/[\r\n]+/g, ' ');
  const headers = [
    `From: ${value(email.sender)}`,
    `To: ${value(email.alias.address)}`,
    `Subject: ${value(email.subject || '(no subject)')}`,
    `Date: ${email.receivedAt.toUTCString()}`,
    'MIME-Version: 1.0',
    `Content-Type: ${email.bodyHtml ? 'text/html' : 'text/plain'}; charset=utf-8`,
    'Content-Transfer-Encoding: 8bit',
  ].join('\r\n');

  return Buffer.from(`${headers}\r\n\r\n${email.bodyHtml || email.bodyText || ''}`);
}

/**
 * The file name of a downloaded email: date and subject, without special characters.
 * A number tells apart names that are already "taken"; the new name is added to them.
 */
export function emlFileName(
  { receivedAt, subject }: Pick<Email, 'receivedAt' | 'subject'>,
  taken = new Set<string>(),
): string {
  const words = (subject ?? '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .slice(0, 50)
    .replace(/^_+|_+$/g, '');
  const base = `${receivedAt.toISOString().slice(0, 10)}_${words || 'email'}`;

  let name = `${base}.eml`;
  // Some file systems do not tell upper and lower case apart.
  for (let number = 2; taken.has(name.toLowerCase()); number++) name = `${base}_${number}.eml`;
  taken.add(name.toLowerCase());
  return name;
}
