import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { call, createApp, createUser, TestUser } from './setup';

describe('Search and filters (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let user: TestUser;
  let other: TestUser;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    user = await createUser(app);
    other = await createUser(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const createAlias = async (owner = user) =>
    (await call(app, 'post', '/api/aliases', owner).expect(201)).body as { id: string; address: string };

  let clock = Date.now() - 3_600_000;
  const createEmail = (
    aliasId: string,
    data: { sender?: string; subject?: string; bodyText?: string; isRead?: boolean; file?: 'attached' | 'inline' } = {},
  ) => {
    const { file, ...email } = data;
    return prisma.email.create({
      data: {
        aliasId,
        sender: 'sender@example.com',
        sizeBytes: 10,
        receivedAt: new Date(++clock),
        ...email,
        ...(file && {
          attachments: {
            create: { position: 0, filename: 'a.txt', contentType: 'text/plain', sizeBytes: 1, isInline: file === 'inline' },
          },
        }),
      },
    });
  };

  const list = async (aliasId: string, query: Record<string, string>) =>
    (await call(app, 'get', `/api/aliases/${aliasId}/emails`, user).query(query).expect(200)).body;
  const search = async (query: Record<string, string>, who = user) =>
    (await call(app, 'get', '/api/emails/search', who).query(query).expect(200)).body;
  const subjects = (body: { items: { subject: string }[] }) => body.items.map((email) => email.subject);

  it('searches sender, subject and text, without regard to case', async () => {
    const { id } = await createAlias();
    await createEmail(id, { sender: 'Kestrel Shop <shop@example.com>', subject: 'by sender' });
    await createEmail(id, { subject: 'about the KESTREL' });
    await createEmail(id, { subject: 'by text', bodyText: 'Your kestrel has shipped' });
    await createEmail(id, { subject: 'unrelated' });

    const found = await list(id, { q: '  Kestrel ' });
    expect(subjects(found)).toEqual(['by text', 'about the KESTREL', 'by sender']);
    // Still the count of the whole inbox.
    expect(found.unreadCount).toBe(4);
    expect(subjects(await list(id, { q: '' }))).toHaveLength(4);
  });

  it('takes "%", "_" and "\\" as they are written', async () => {
    const { id } = await createAlias();
    await createEmail(id, { subject: '100% sure' });
    await createEmail(id, { subject: '100 percent' });
    await createEmail(id, { subject: 'file_name' });
    await createEmail(id, { subject: 'filename' });
    await createEmail(id, { subject: 'C:\\temp' });

    expect(subjects(await list(id, { q: '100%' }))).toEqual(['100% sure']);
    expect(subjects(await list(id, { q: '%' }))).toEqual(['100% sure']);
    expect(subjects(await list(id, { q: '_' }))).toEqual(['file_name']);
    expect(subjects(await list(id, { q: '\\' }))).toEqual(['C:\\temp']);
  });

  it('filters by unread and by attachments, also together with a search', async () => {
    const { id } = await createAlias();
    await createEmail(id, { subject: 'read with file', isRead: true, file: 'attached' });
    await createEmail(id, { subject: 'unread with file', file: 'attached' });
    await createEmail(id, { subject: 'unread with image in the text', file: 'inline' });
    await createEmail(id, { subject: 'unread plain' });

    expect(subjects(await list(id, { unread: 'true' }))).toEqual([
      'unread plain',
      'unread with image in the text',
      'unread with file',
    ]);
    expect(subjects(await list(id, { hasAttachments: 'true' }))).toEqual(['unread with file', 'read with file']);
    expect(subjects(await list(id, { unread: 'true', hasAttachments: 'true', q: 'file' }))).toEqual([
      'unread with file',
    ]);
    expect(subjects(await list(id, { unread: 'false' }))).toHaveLength(4);
    await call(app, 'get', `/api/aliases/${id}/emails`, user).query({ unread: 'yes' }).expect(400);
  });

  it('pages through the matches only', async () => {
    const { id } = await createAlias();
    for (let i = 0; i < 7; i++) {
      await createEmail(id, { subject: `wanted ${i}` });
      await createEmail(id, { subject: `other ${i}` });
    }

    const found: string[] = [];
    let cursor: string | null = null;
    do {
      const page: { items: { subject: string }[]; nextCursor: string | null } = await list(id, {
        q: 'wanted',
        limit: '3',
        ...(cursor && { cursor }),
      });
      found.push(...subjects(page));
      cursor = page.nextCursor;
    } while (cursor);
    expect(found).toEqual([6, 5, 4, 3, 2, 1, 0].map((i) => `wanted ${i}`));
  });

  it('searches all own addresses, and never those of others', async () => {
    const [first, second] = [await createAlias(), await createAlias()];
    const foreign = await createAlias(other);
    await createEmail(first.id, { subject: 'zebra one' });
    await createEmail(second.id, { subject: 'zebra two' });
    await createEmail(foreign.id, { subject: 'zebra foreign' });
    const deleted = await createEmail(first.id, { subject: 'zebra deleted' });
    await call(app, 'delete', `/api/emails/${deleted.id}`, user).expect(200);

    const found = await search({ q: 'zebra' });
    expect(subjects(found)).toEqual(['zebra two', 'zebra one']);
    expect(found.items[0]).toMatchObject({ aliasId: second.id, aliasAddress: second.address, attachmentCount: 0 });
    expect(found.items[0]).not.toHaveProperty('bodyText');
    expect(subjects(await search({ q: 'zebra' }, other))).toEqual(['zebra foreign']);

    const page = await search({ q: 'zebra', limit: '1' });
    expect(subjects(await search({ q: 'zebra', limit: '1', cursor: page.nextCursor }))).toEqual(['zebra one']);

    // Not through the list of a foreign address either.
    await call(app, 'get', `/api/aliases/${foreign.id}/emails`, user).query({ q: 'zebra' }).expect(404);
  });

  it('needs a login and something to search for', async () => {
    await call(app, 'get', '/api/emails/search?q=a').expect(401);
    await call(app, 'get', '/api/emails/search', user).expect(400);
    await call(app, 'get', '/api/emails/search', user).query({ q: '   ' }).expect(400);
    await call(app, 'get', '/api/emails/search', user).query({ q: 'a'.repeat(201) }).expect(400);
    await call(app, 'get', '/api/emails/search?q=a%00b', user).expect(400);
    await call(app, 'get', '/api/emails/search?q=a&q=b', user).expect(400);
  });

  it('searches 500 emails in under 200 ms', async () => {
    const searcher = await createUser(app);
    const aliases = [await createAlias(searcher), await createAlias(searcher)];
    // About 10 KB of text each.
    const filler = 'Lorem ipsum dolor sit amet. '.repeat(360);
    await prisma.email.createMany({
      data: Array.from({ length: 500 }, (_, i) => ({
        aliasId: aliases[i % 2].id,
        sender: 'sender@example.com',
        subject: `Mail ${i}`,
        bodyText: i % 100 === 0 ? `${filler} needle` : filler,
      })),
    });

    // The worst case: the whole text of every email is read.
    for (const url of ['/api/emails/search?q=needle', `/api/aliases/${aliases[0].id}/emails?q=needle`]) {
      const started = performance.now();
      const res = await call(app, 'get', url, searcher).expect(200);
      const took = performance.now() - started;
      expect(res.body.items).toHaveLength(5);
      expect(took).toBeLessThan(200);
    }
  });
});
