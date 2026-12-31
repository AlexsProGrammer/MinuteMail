import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { catchMail } from './mail';
import { call, connectSocket, createApp, createUser, mailer, outcome, PASSWORD, TestUser } from './setup';

describe('Admin area (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let mail: Awaited<ReturnType<typeof catchMail>>;
  let admin: TestUser;

  beforeAll(async () => {
    mail = await catchMail();
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await createAdmin();
  });

  afterAll(async () => {
    await app.close();
    await mail.close();
  });

  async function createAdmin() {
    const user = await createUser(app);
    await prisma.user.update({ where: { id: user.id }, data: { isMasterAdmin: true } });
    return user;
  }
  const patch = (actor: TestUser, id: string, body: object) =>
    call(app, 'patch', `/api/admin/users/${id}`, actor).send(body);

  it('answers 403 to normal users on every admin route', async () => {
    const user = await createUser(app);
    const routes = (app.getHttpAdapter().getInstance() as any).router.stack
      .filter((layer: any) => /^\/api\/(admin|invites)(?!\/validate)/.test(layer.route?.path ?? ''))
      .flatMap((layer: any) =>
        Object.keys(layer.route.methods).map((method) => [method, layer.route.path.replace(':id', admin.id)]),
      );
    expect(routes.length).toBeGreaterThanOrEqual(8);

    for (const [method, path] of routes) {
      const res = await call(app, method as 'get', path, user).send({});
      expect([method, path, res.status]).toEqual([method, path, 403]);
    }
  });

  it('lists accounts with their usage, but nothing about the emails', async () => {
    const user = await createUser(app);
    const alias = (await call(app, 'post', '/api/aliases', user).expect(201)).body;
    await prisma.email.create({
      data: { aliasId: alias.id, sender: 'secret@sender.test', subject: 'Secret', sizeBytes: 1234 },
    });

    const res = await call(app, 'get', `/api/admin/users?search=${user.email.toUpperCase()}`, admin).expect(200);

    expect(res.body).toMatchObject({
      total: 1,
      page: 1,
      items: [{ id: user.id, aliasCount: 1, emailCount: 1, storageBytes: 1234, isActive: true }],
    });
    const overview = await call(app, 'get', '/api/admin/overview', admin).expect(200);
    expect(overview.body.services).toEqual({ database: 'ok', redis: 'ok', outgoingMail: true });
    for (const body of [res.body, overview.body]) {
      expect(JSON.stringify(body)).not.toMatch(/secret|password/i);
    }
    await call(app, 'get', '/api/admin/users?pageSize=1000', admin).expect(400);
  });

  it('locks an account: sessions, sockets and incoming mail end', async () => {
    const user = await createUser(app);
    const alias = (await call(app, 'post', '/api/aliases', user).expect(201)).body;
    const socket = connectSocket(app, user.cookie);
    expect(await outcome(socket)).toBe('connected');
    const closed = new Promise<string>((resolve) => socket.once('disconnect', resolve));
    const send = () => mailer().sendMail({ from: 's@example.com', to: alias.address, text: 'x' });

    await patch(admin, user.id, { isActive: false }).expect(200);

    expect(await closed).toBe('io server disconnect');
    await call(app, 'get', '/api/aliases', user).expect(401);
    await expect(send()).rejects.toThrow();
    expect(await prisma.email.count({ where: { aliasId: alias.id } })).toBe(0);

    await patch(admin, user.id, { isActive: true }).expect(200);
    await send();
    socket.close();
  });

  it('ends sessions and sends a reset link', async () => {
    const user = await createUser(app);
    await call(app, 'post', `/api/admin/users/${user.id}/end-sessions`, admin).expect(204);
    await call(app, 'get', '/api/aliases', user).expect(401);

    await call(app, 'post', `/api/admin/users/${user.id}/reset-link`, admin).expect(202);
    const token = await mail.token(user.email);
    await call(app, 'post', '/api/auth/reset-password').send({ token, password: PASSWORD }).expect(204);
  });

  it('does not let admins lock or demote themselves', async () => {
    await patch(admin, admin.id, { isActive: false }).expect(400);
    await patch(admin, admin.id, { isMasterAdmin: false }).expect(400);
    await patch(admin, admin.id, { isMasterAdmin: 'no' }).expect(400);
  });

  it('keeps one admin when two demote each other at the same time', async () => {
    for (const change of [{ isMasterAdmin: false }, { isActive: false }]) {
      // Only these two are admins.
      await prisma.user.updateMany({ data: { isMasterAdmin: false } });
      const first = await createAdmin();
      const second = await createAdmin();

      const results = await Promise.all([patch(first, second.id, change), patch(second, first.id, change)]);

      // The loser is refused, or has lost the session already.
      const statuses = results.map((r) => r.status).sort();
      expect(statuses[0]).toBe(200);
      expect([401, 403]).toContain(statuses[1]);
      expect(await prisma.user.count({ where: { isMasterAdmin: true, isActive: true } })).toBe(1);
    }
  });
});
