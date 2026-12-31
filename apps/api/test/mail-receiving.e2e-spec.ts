// Must come first: the settings are read while the app is imported.
import './small-limits';
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { ConsoleLogger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { CleanupService } from './../src/modules/cleanup/cleanup.service';
import { PrismaService } from './../src/prisma/prisma.service';
import { call, createApp, createUser, TestUser } from './setup';
import { connectSmtp } from './smtp-client';

const MB = 1024 * 1024;
const MESSAGE = 'From: sender@example.org\r\nSubject: Hello\r\n\r\nBody\r\n';

describe('Receiving mail (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let user: TestUser;

  // Directly, because creating addresses over the API is rate limited.
  const createAlias = () =>
    prisma.alias.create({
      data: {
        address: `${Math.random().toString(16).slice(2, 10)}@test.local`,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        userId: user.id,
      },
    });
  const stored = (aliasId: string) => prisma.email.findMany({ where: { aliasId } });

  /** Sends one message and returns the answer to its data. */
  const send = async (recipients: string[], message = MESSAGE) => {
    const smtp = await connectSmtp();
    await smtp.envelope(recipients);
    const answer = await smtp.data(message);
    smtp.close();
    return answer;
  };

  const download = (id: string) =>
    call(app, 'get', `/api/emails/${id}/download`, user)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200)
      .expect('Content-Type', /^message\/rfc822/);

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    user = await createUser(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 550 to an unknown, an expired and a deleted address, with the code once', async () => {
    const expired = await createAlias();
    await prisma.alias.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const deleted = await createAlias();
    await call(app, 'delete', `/api/aliases/${deleted.id}`, user).expect(200);

    const smtp = await connectSmtp();
    const answers = await smtp.envelope(['nobody@test.local', expired.address, deleted.address]);
    smtp.close();

    expect(answers).toEqual(['550 Invalid recipient', '550 Alias expired', '550 Invalid recipient']);
  });

  it('refuses more recipients than allowed with 452', async () => {
    const aliases = [];
    for (let i = 0; i < 5; i++) aliases.push(await createAlias());

    const smtp = await connectSmtp();
    const answers = await smtp.envelope(aliases.map((alias) => alias.address));
    smtp.close();

    expect(answers.slice(0, 4)).toEqual(Array(4).fill('250 Accepted'));
    expect(answers[4]).toBe('452 Too many recipients');
  });

  it('refuses an announced size that is too large before the data', async () => {
    const smtp = await connectSmtp();
    await smtp.command('EHLO sender.example.org');
    const answer = await smtp.command(`MAIL FROM:<sender@example.org> SIZE=${11 * MB}`);
    smtp.close();

    expect(answer).toMatch(/^552 /);
  });

  it('answers 552 to an email above the limit and keeps the connection', async () => {
    const alias = await createAlias();
    const smtp = await connectSmtp();
    await smtp.envelope([alias.address]);
    const line = `${'x'.repeat(1022)}\r\n`;

    expect(await smtp.data(line.repeat(11 * 1024))).toBe('552 The email is too large');
    expect(await smtp.command('NOOP')).toMatch(/^250 /);
    smtp.close();
    expect(await stored(alias.id)).toEqual([]);
  });

  it('cuts off a 25 MB email without an announced size, in bounded memory', async () => {
    const alias = await createAlias();
    const smtp = await connectSmtp();
    await smtp.envelope([alias.address]);
    await smtp.command('DATA');

    const chunk = Buffer.from(`${'x'.repeat(1022)}\r\n`.repeat(64));
    const used = () => process.memoryUsage().arrayBuffers;
    const before = used();
    let peak = before;
    for (let sent = 0; sent < 25 * MB; sent += chunk.length) {
      await smtp.write(chunk);
      peak = Math.max(peak, used());
    }
    await smtp.write('.\r\n');

    expect(await smtp.next()).toBe('552 The email is too large');
    expect(await smtp.next()).toBe('closed');
    // The client only ever holds one chunk; the server at most the limit.
    expect(peak - before).toBeLessThan(40 * MB);
    expect(await stored(alias.id)).toEqual([]);
  }, 30_000);

  it('ignores upper and lower case', async () => {
    const { body: alias } = await call(app, 'post', '/api/aliases', user).send({ slug: ' Alice ' }).expect(201);
    expect(alias.address).toBe('alice@test.local');

    expect(await send(['Alice@TEST.LOCAL'])).toMatch(/^250 /);
    expect(await stored(alias.id)).toHaveLength(1);
    await call(app, 'post', '/api/aliases', user).send({ slug: 'ALICE' }).expect(409);
    const check = await call(app, 'get', '/api/aliases/check/AlIcE', user).expect(200);
    expect(check.body.available).toBe(false);
  });

  it('refuses names that are short or have misplaced dots', async () => {
    for (const slug of ['ab', '.abc', 'abc.', 'a..c']) {
      await call(app, 'post', '/api/aliases', user).send({ slug }).expect(400);
      const check = await call(app, 'get', `/api/aliases/check/${slug}`, user).expect(200);
      expect(check.body).toEqual({ available: false, reason: 'invalid' });
    }
  });

  it('accepts and discards emails of a paused address', async () => {
    const alias = await createAlias();
    await call(app, 'patch', `/api/aliases/${alias.id}/pause`, user).send({ paused: true }).expect(200);

    expect(await send([alias.address])).toMatch(/^250 /);
    expect(await stored(alias.id)).toEqual([]);

    await call(app, 'patch', `/api/aliases/${alias.id}/pause`, user).send({ paused: false }).expect(200);
    expect(await send([alias.address])).toMatch(/^250 /);
    expect(await stored(alias.id)).toHaveLength(1);
  });

  it('answers 451 when the database fails', async () => {
    const alias = await createAlias();
    const findUnique = jest.spyOn(prisma.alias, 'findUnique').mockRejectedValueOnce(new Error('down') as never);

    const smtp = await connectSmtp();
    const answers = await smtp.envelope([alias.address]);
    smtp.close();
    findUnique.mockRestore();

    expect(answers).toEqual(['451 Temporary server error']);
  });

  it('delivers to the others when one mailbox is paused and one is full', async () => {
    const [paused, full, normal] = [await createAlias(), await createAlias(), await createAlias()];
    await call(app, 'patch', `/api/aliases/${paused.id}/pause`, user).send({ paused: true }).expect(200);
    for (let i = 0; i < 3; i++) expect(await send([full.address])).toMatch(/^250 /);

    expect(await send([paused.address, full.address, normal.address])).toMatch(/^250 /);

    expect(await stored(paused.id)).toEqual([]);
    expect(await stored(full.id)).toHaveLength(3);
    expect(await stored(normal.id)).toHaveLength(1);
    expect(await send([full.address])).toBe('552 Mailbox full');
    // A refusal would give the pause away.
    expect(await send([paused.address, full.address])).toMatch(/^250 /);

    const { body } = await call(app, 'get', `/api/aliases/${full.id}`, user).expect(200);
    expect(body.isFull).toBe(true);
  });

  it('counts the size of a mailbox and keeps simultaneous deliveries within the limit', async () => {
    const large = await createAlias();
    const body = `${'x'.repeat(998)}\r\n`.repeat(1100);
    expect(await send([large.address], `Subject: Large\r\n\r\n${body}`)).toMatch(/^250 /);
    expect(await send([large.address])).toBe('552 Mailbox full');

    const busy = await createAlias();
    const answers = await Promise.all(Array.from({ length: 6 }, () => send([busy.address])));
    expect(answers.filter((answer) => answer.startsWith('250'))).toHaveLength(3);
    expect(await stored(busy.id)).toHaveLength(3);
  });

  it('keeps the original, and downloading it does not mark the email as read', async () => {
    const alias = await createAlias();
    const original =
      'From: =?utf-8?q?J=C3=BCrgen?= <juergen@example.org>\r\n' +
      `To: ${alias.address}\r\n` +
      'Subject: =?utf-8?b?R3LDvMOfZSDwn46J?=\r\n' +
      'MIME-Version: 1.0\r\n' +
      'Content-Type: text/plain; charset=utf-8\r\n' +
      'Content-Transfer-Encoding: 8bit\r\n' +
      '\r\n' +
      'Schöne Grüße 🎉\r\n';
    expect(await send([alias.address], original)).toMatch(/^250 /);

    const [email] = await stored(alias.id);
    expect(email).toMatchObject({
      subject: 'Grüße 🎉',
      bodyText: 'Schöne Grüße 🎉\n',
      sizeBytes: Buffer.byteLength(original),
    });
    expect(email.sender).toContain('Jürgen');

    const res = await download(email.id);
    expect(Buffer.compare(res.body, Buffer.from(original))).toBe(0);
    expect((await stored(alias.id))[0].isRead).toBe(false);

    await call(app, 'delete', `/api/emails/${email.id}`, user).expect(200);
    // Kept while the deletion can be undone, then removed with its original.
    await prisma.email.update({ where: { id: email.id }, data: { deletedAt: new Date(Date.now() - 11 * 60_000) } });
    await app.get(CleanupService).handleDeletedEmails();
    expect(await prisma.emailSource.findUnique({ where: { emailId: email.id } })).toBeNull();
  });

  it('stores NUL characters and encoded line breaks without adding headers', async () => {
    const alias = await createAlias();
    const original = 'Subject: =?utf-8?q?A=00B=0D=0ABcc:_evil@example.org?=\r\n\r\nBo\0dy\r\n';
    expect(await send([alias.address], original)).toMatch(/^250 /);

    const [email] = await stored(alias.id);
    expect(email.subject).not.toContain('\0');
    expect(email.bodyText).toBe('Body\n');

    const headersOf = (eml: Buffer) => eml.toString().split('\r\n\r\n')[0].split('\r\n');
    const res = await download(email.id);
    expect(headersOf(res.body).filter((line) => line.startsWith('Bcc'))).toEqual([]);

    // An email from before the original was kept is rebuilt.
    await prisma.emailSource.delete({ where: { emailId: email.id } });
    await prisma.email.update({ where: { id: email.id }, data: { subject: 'A\r\nBcc: evil@example.org' } });
    const rebuilt = await download(email.id);
    expect(headersOf(rebuilt.body).filter((line) => line.startsWith('Bcc'))).toEqual([]);
    expect(headersOf(rebuilt.body)).toContain('Content-Type: text/plain; charset=utf-8');
  });

  it('writes no complete address into the normal log', async () => {
    const alias = await createAlias();
    // Collects what the normal level prints, which leaves out debug.
    let output = '';
    const collect = (...parts: unknown[]) => void (output += `${parts.join(' ')}\n`);
    app.useLogger({ log: collect, warn: collect, error: collect });

    await send([alias.address]);
    app.useLogger(new ConsoleLogger());

    expect(output).toContain(alias.id.slice(0, 8));
    expect(output).not.toContain(alias.address);
    expect(output).not.toContain('sender@example.org');
  });
});
