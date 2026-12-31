import { createHash, randomBytes } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { call, createApp, createUser, mailer, TestUser } from './setup';
import { unzip } from './unzip';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpcmgAAAABJRU5ErkJggg==',
  'base64',
);
const sha = (content: Buffer) => createHash('sha256').update(content).digest('hex');

describe('Attachments (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let user: TestUser;
  let alias: { id: string; address: string };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    user = await createUser(app);
    alias = (await call(app, 'post', '/api/aliases', user).expect(201)).body;
  });

  afterAll(async () => {
    await app.close();
  });

  /** Sends an email and returns it as the API shows it. */
  async function receive(subject: string, message: object) {
    await mailer().sendMail({ from: 'sender@example.org', to: alias.address, subject, ...message });
    const { id } = await prisma.email.findFirstOrThrow({ where: { aliasId: alias.id, subject } });
    return (await call(app, 'get', `/api/emails/${id}`, user).expect(200)).body;
  }

  const binary = (url: string, as = user) =>
    call(app, 'get', url, as)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });

  const listed = async (id: string) => {
    const res = await call(app, 'get', `/api/aliases/${alias.id}/emails`, user).expect(200);
    return res.body.items.find((email: { id: string }) => email.id === id);
  };

  it('gives back a file exactly as it was sent, as a download that cannot run', async () => {
    const content = randomBytes(100_000);
    const email = await receive('Only a PDF', {
      attachments: [{ filename: 'Rechnung für März (1).pdf', content, contentType: 'application/pdf' }],
    });
    expect(email.attachments).toEqual([
      expect.objectContaining({
        filename: 'Rechnung für März (1).pdf',
        contentType: 'application/pdf',
        sizeBytes: content.length,
      }),
    ]);

    const res = await binary(`/api/emails/${email.id}/attachments/${email.attachments[0].id}`).expect(200);
    expect(sha(res.body)).toBe(sha(content));
    expect(res.headers['content-type']).toBe('application/octet-stream');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBe("sandbox; default-src 'none'");
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="Rechnung f_r M_rz (1).pdf"; filename*=UTF-8''Rechnung%20f%C3%BCr%20M%C3%A4rz%20%281%29.pdf`,
    );
  });

  it('keeps files with the same name and without a name apart', async () => {
    const email = await receive('Twins', {
      text: 'see files',
      attachments: [
        { filename: 'scan.pdf', content: 'first' },
        { filename: 'scan.pdf', content: 'second' },
        { filename: false, content: 'nameless', contentType: 'text/plain' },
      ],
    });
    expect(email.attachments.map((file: { filename: string }) => file.filename)).toEqual([
      'scan.pdf',
      'scan.pdf',
      'attachment-3',
    ]);

    const res = await binary(`/api/emails/${email.id}/attachments.zip`).expect(200);
    const files = unzip(res.body);
    expect(Object.keys(files)).toEqual(['scan.pdf', 'scan (2).pdf', 'attachment-3']);
    expect(files['scan (2).pdf'].toString()).toBe('second');
    expect((await listed(email.id)).id).toBe(email.id);
  });

  it('removes paths and direction characters from names', async () => {
    const email = await receive('Tricky', {
      attachments: [{ filename: '../../etc/invoice\u202Efdp.exe', content: 'x' }],
    });
    expect(email.attachments[0].filename).toBe('invoicefdp.exe');
  });

  it('keeps at most 50 attachments of an email', async () => {
    const email = await receive('Sixty', {
      attachments: Array.from({ length: 60 }, (_, i) => ({ filename: `${i}.txt`, content: `${i}` })),
    });
    expect(email.attachments).toHaveLength(50);
    expect(email.attachments[49].filename).toBe('49.txt');
  });

  it('shows an embedded image in the text and not as a file', async () => {
    const email = await receive('Logo', {
      // Written plainly, inside CSS, and with an encoded "@".
      html: '<p>Hi</p><img src="cid:logo@x"><div style="background:url(cid:bg@x)"></div><img src="cid:enc%40x">',
      attachments: [
        { filename: 'logo.png', content: PNG, cid: 'logo@x' },
        { filename: 'bg.png', content: PNG, cid: 'bg@x' },
        { filename: 'enc.png', content: PNG, cid: 'enc@x' },
        { filename: 'unused.png', content: PNG, cid: 'unused@x' },
      ],
    });
    expect(email.bodyHtml).not.toContain('cid:');
    expect(email.bodyHtml).toContain(`data:image/png;base64,${PNG.toString('base64')}`);
    expect(email.attachments.map((file: { filename: string }) => file.filename)).toEqual(['unused.png']);
  });

  it('gives an HTML attachment only as a download, and nothing to another user', async () => {
    const email = await receive('Page', {
      attachments: [{ filename: 'page.html', content: '<script>alert(1)</script>', contentType: 'text/html' }],
    });
    const url = `/api/emails/${email.id}/attachments/${email.attachments[0].id}`;
    const res = await binary(url).expect(200);
    expect(res.headers['content-type']).toBe('application/octet-stream');
    expect(res.headers['content-disposition']).toMatch(/^attachment;/);

    const other = await createUser(app);
    await call(app, 'get', url, other).expect(404);
    await call(app, 'get', `/api/emails/${email.id}/attachments.zip`, other).expect(404);
    await call(app, 'get', `/api/emails/${email.id}/source`, other).expect(404);
    await call(app, 'get', url).expect(401);
  });

  it('finds a code, also in an email with HTML only, and lists it', async () => {
    const email = await receive('Confirm your address', {
      html: '<p>Your verification code is <b>482913</b>.</p>',
    });
    expect(email.code).toBe('482913');
    expect((await listed(email.id)).code).toBe('482913');
  });

  it('shows the original as plain text', async () => {
    const email = await receive('Original', { text: 'as it came' });
    const res = await call(app, 'get', `/api/emails/${email.id}/source`, user).expect(200);
    expect(res.headers['content-type']).toBe('text/plain; charset=utf-8');
    expect(res.headers['content-security-policy']).toBe("sandbox; default-src 'none'");
    expect(res.text).toContain('Subject: Original');
    expect(res.text).toContain('as it came');
  });

  it('answers many downloads of one user, two at a time', async () => {
    const email = await receive('Parallel', { attachments: [{ filename: 'a.bin', content: randomBytes(10_000) }] });
    const url = `/api/emails/${email.id}/attachments/${email.attachments[0].id}`;
    await Promise.all(Array.from({ length: 6 }, () => binary(url).expect(200)));
    await binary(url).expect(200);
  });
});
