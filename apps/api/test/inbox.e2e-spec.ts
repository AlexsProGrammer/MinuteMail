import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { CleanupService } from './../src/modules/cleanup/cleanup.service';
import { PrismaService } from './../src/prisma/prisma.service';
import { call, createApp, createUser, TestUser } from './setup';

describe('Inbox (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let user: TestUser;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    user = await createUser(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const createAlias = async () => (await call(app, 'post', '/api/aliases', user).expect(201)).body.id as string;
  const createEmail = (aliasId: string, data: { subject?: string; isRead?: boolean; receivedAt?: Date } = {}) =>
    prisma.email.create({
      data: { aliasId, sender: 'sender@example.com', sizeBytes: 10, source: { create: { raw: Buffer.from('x') } }, ...data },
    });
  const age = (id: string, minutes: number) =>
    prisma.email.update({ where: { id }, data: { deletedAt: new Date(Date.now() - minutes * 60_000) } });

  it('hides a deleted email everywhere until it is restored, with its read state', async () => {
    const aliasId = await createAlias();
    const email = await createEmail(aliasId, { isRead: true });
    const unread = await createEmail(aliasId);
    const ids = [email.id, unread.id];

    const res = await call(app, 'delete', '/api/emails', user).send({ ids }).expect(200);
    expect(res.body.deletedIds.sort()).toEqual([...ids].sort());
    // Deleting again, and something unknown, is skipped.
    const again = await call(app, 'delete', '/api/emails', user).send({ ids }).expect(200);
    expect(again.body).toEqual({ deletedIds: [] });

    await call(app, 'get', `/api/emails/${email.id}`, user).expect(404);
    await call(app, 'get', `/api/emails/${email.id}/download`, user).expect(404);
    await call(app, 'patch', `/api/emails/${email.id}/read`, user).send({ isRead: false }).expect(404);
    await call(app, 'delete', `/api/emails/${email.id}`, user).expect(404);
    const count = await call(app, 'get', `/api/aliases/${aliasId}/unread-count`, user).expect(200);
    expect(count.body).toEqual({ unreadCount: 0 });
    const aliases = await call(app, 'get', '/api/aliases', user).expect(200);
    expect(aliases.body.find((alias: { id: string }) => alias.id === aliasId).unreadCount).toBe(0);

    await age(email.id, 9);
    const restored = await call(app, 'post', '/api/emails/restore', user).send({ ids }).expect(200);
    expect(restored.body.restoredIds.sort()).toEqual([...ids].sort());
    expect((await prisma.email.findUnique({ where: { id: email.id } })).isRead).toBe(true);
    expect((await prisma.email.findUnique({ where: { id: unread.id } })).isRead).toBe(false);
  });

  it('removes a deleted email and its original after 10 minutes', async () => {
    const aliasId = await createAlias();
    const [old, recent] = [await createEmail(aliasId), await createEmail(aliasId)];
    await age(old.id, 11);
    await age(recent.id, 9);

    // Too late to undo, even before the job ran.
    const res = await call(app, 'post', '/api/emails/restore', user).send({ ids: [old.id] }).expect(200);
    expect(res.body).toEqual({ restoredIds: [] });

    await app.get(CleanupService).handleDeletedEmails();
    expect(await prisma.email.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.emailSource.findUnique({ where: { emailId: old.id } })).toBeNull();
    expect(await prisma.email.findUnique({ where: { id: recent.id } })).not.toBeNull();
  });

  it('pages through 120 emails without gaps, while new ones arrive', async () => {
    const aliasId = await createAlias();
    const start = Date.now() - 60_000;
    // Every three share a time, also across the borders of pages.
    const created: string[] = [];
    for (let i = 0; i < 120; i++) {
      created.push((await createEmail(aliasId, { receivedAt: new Date(start + Math.floor(i / 3)) })).id);
    }
    const page = async (cursor?: string) =>
      (await call(app, 'get', `/api/aliases/${aliasId}/emails`, user).query(cursor ? { cursor } : {}).expect(200))
        .body;

    const pages = [await page()];
    while (pages[pages.length - 1].nextCursor) {
      await createEmail(aliasId);
      pages.push(await page(pages[pages.length - 1].nextCursor));
    }

    expect(pages.map((p) => p.items.length)).toEqual([50, 50, 20]);
    const seen = pages.flatMap((p) => p.items.map((email: { id: string }) => email.id));
    expect(seen.sort()).toEqual([...created].sort());
    expect(pages[0].unreadCount).toBe(120);

    for (const query of [{ cursor: 'nonsense' }, { limit: 0 }, { limit: 101 }]) {
      await call(app, 'get', `/api/aliases/${aliasId}/emails`, user).query(query).expect(400);
    }
  });
});
