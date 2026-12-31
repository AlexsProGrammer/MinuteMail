import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { call, createApp, createUser, ORIGIN, TestUser } from './setup';

const PUBLIC = [
  'POST /api/auth/login',
  // Takes only a preliminary session, see two-factor.e2e-spec.ts.
  'POST /api/auth/login/2fa',
  'POST /api/auth/register',
  'GET /api/auth/me',
  'POST /api/auth/verify-email',
  'POST /api/auth/forgot-password',
  'POST /api/auth/reset-password',
  'GET /api/invites/validate/:token',
  'GET /api/config',
  'GET /api/status',
  'GET /api/legal/:page',
];

type Method = 'get' | 'post' | 'patch' | 'delete';

describe('Access control (E2E)', () => {
  let app: NestExpressApplication;
  let owner: TestUser;
  let stranger: TestUser;
  let aliasId: string;
  let emailId: string;
  let routes: { method: Method; path: string }[];

  beforeAll(async () => {
    app = await createApp();
    owner = await createUser(app);
    stranger = await createUser(app);
    aliasId = (await call(app, 'post', '/api/aliases', owner).expect(201)).body.id;
    const email = await app.get(PrismaService).email.create({
      data: { aliasId, sender: 'sender@example.com', subject: 'Private' },
    });
    emailId = email.id;

    // Every registered route, so that new routes are covered automatically.
    const stack = (app.getHttpAdapter().getInstance() as any).router.stack;
    routes = stack
      .filter((layer: any) => layer.route)
      .flatMap((layer: any) =>
        Object.keys(layer.route.methods).map((method) => ({
          method: method as Method,
          path: layer.route.path as string,
        })),
      );
  });

  afterAll(async () => {
    await app.close();
  });

  const name = (route: { method: string; path: string }) => `${route.method.toUpperCase()} ${route.path}`;
  const fill = (path: string) =>
    path
      .replace(':aliasId', aliasId)
      .replace(/(\/aliases\/):id/, `$1${aliasId}`)
      .replace(/(\/emails\/):id/, `$1${emailId}`)
      .replace(':id', aliasId)
      // Any valid ID: the email is refused first.
      .replace(':attachmentId', emailId)
      .replace(':slug', 'someone');

  it('needs a session for every route that is not public', async () => {
    const names = routes.map(name);
    expect(names.length).toBeGreaterThan(20);
    expect(names).toEqual(expect.arrayContaining(PUBLIC));

    const open: string[] = [];
    for (const route of routes.filter((r) => !PUBLIC.includes(name(r)))) {
      const res = await request(app.getHttpServer())[route.method](fill(route.path)).set('Origin', ORIGIN);
      if (res.status !== 401) open.push(`${name(route)} → ${res.status}`);
    }
    expect(open).toEqual([]);
  });

  it('hides the aliases and emails of other users', async () => {
    const owned = routes.filter(
      (r) => /^\/api\/(aliases|emails)\/:(id|aliasId)/.test(r.path),
    );
    expect(owned.length).toBeGreaterThan(8);

    const open: string[] = [];
    for (const route of owned) {
      // Valid input, so that only the ownership can stand in the way.
      const body = route.path.endsWith('/read')
        ? { isRead: false }
        : route.path.endsWith('/pause')
          ? { paused: true }
          : route.method === 'patch' && route.path.endsWith('/:id')
            ? { note: 'Mine now' }
            : {};
      const res = await call(app, route.method, fill(route.path), stranger).send(body);
      if (res.status !== 404) open.push(`${name(route)} → ${res.status}`);
    }
    const skipped = await call(app, 'delete', '/api/emails', stranger).send({ ids: [emailId] }).expect(200);
    expect(skipped.body).toEqual({ deletedIds: [] });
    expect(open).toEqual([]);

    // Nothing was changed by the attempts.
    const alias = await call(app, 'get', `/api/aliases/${aliasId}`, owner).expect(200);
    expect(alias.body).toMatchObject({ isPaused: false, note: null });
    const emails = await call(app, 'get', `/api/aliases/${aliasId}/emails`, owner).expect(200);
    expect(emails.body.items).toMatchObject([{ id: emailId, isRead: false }]);
  });

  it('deletes and restores only the own emails of a mixed list', async () => {
    const own = (await call(app, 'post', '/api/aliases', stranger).expect(201)).body.id;
    const mine = await app.get(PrismaService).email.create({ data: { aliasId: own, sender: 's' } });

    const prisma = app.get(PrismaService);
    const deletedAt = async (id: string) => (await prisma.email.findUnique({ where: { id } })).deletedAt;
    const ids = [mine.id, emailId];

    const res = await call(app, 'delete', '/api/emails', stranger).send({ ids }).expect(200);
    expect(res.body).toEqual({ deletedIds: [mine.id] });
    expect(await deletedAt(emailId)).toBeNull();

    // The owner's deletion cannot be undone by someone else.
    await call(app, 'delete', '/api/emails', owner).send({ ids: [emailId] }).expect(200);
    const restored = await call(app, 'post', '/api/emails/restore', stranger).send({ ids }).expect(200);
    expect(restored.body).toEqual({ restoredIds: [mine.id] });
    expect(await deletedAt(emailId)).not.toBeNull();
    await call(app, 'post', '/api/emails/restore', owner).send({ ids: [emailId] }).expect(200);
  });
});
