import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { simpleParser } from 'mailparser';
import * as request from 'supertest';
import { PrismaService } from './../src/prisma/prisma.service';
import { call, connectSocket, createApp, createUser, login, mailer, outcome, PASSWORD, TestUser } from './setup';
import { unzip } from './unzip';

describe('Data lifecycle (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  const createAlias = async (user: TestUser) => (await call(app, 'post', '/api/aliases', user).expect(201)).body;
  const send = (to: string, subject = 'Hello') =>
    mailer().sendMail({ from: 'sender@example.com', to, subject, text: `Text of ${subject}` });
  const download = (user: TestUser) =>
    call(app, 'get', '/api/account/export', user)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });

  it('deletes an alias with its emails and originals, and reserves the address', async () => {
    const user = await createUser(app);
    // A chosen name: only such a name can be asked for again.
    const slug = `once${Math.floor(Math.random() * 1e9)}`;
    const alias = (await call(app, 'post', '/api/aliases', user).send({ slug }).expect(201)).body;
    await send(alias.address);
    const email = await prisma.email.findFirst({ where: { aliasId: alias.id } });
    expect(await prisma.emailSource.count({ where: { emailId: email.id } })).toBe(1);

    await call(app, 'delete', `/api/aliases/${alias.id}`, user).expect(200);

    expect(await prisma.alias.count({ where: { id: alias.id } })).toBe(0);
    expect(await prisma.email.count({ where: { id: email.id } })).toBe(0);
    expect(await prisma.emailSource.count({ where: { emailId: email.id } })).toBe(0);
    expect(await prisma.usedAddress.count({ where: { address: alias.address } })).toBe(1);
    await call(app, 'post', '/api/aliases', user).send({ slug }).expect(409);
    await expect(send(alias.address)).rejects.toMatchObject({ responseCode: 550 });
  });

  it('refuses mail to an expired alias until it is restored', async () => {
    const user = await createUser(app);
    const alias = await createAlias(user);
    await prisma.alias.update({ where: { id: alias.id }, data: { expiresAt: new Date(Date.now() - 60_000) } });

    await expect(send(alias.address)).rejects.toMatchObject({ responseCode: 550 });
    await call(app, 'patch', `/api/aliases/${alias.id}/extend`, user).expect(200);
    await send(alias.address);
    expect(await prisma.email.count({ where: { aliasId: alias.id } })).toBe(1);
  });

  it('exports the account, the aliases and every email', async () => {
    const user = await createUser(app);
    const alias = await createAlias(user);
    await send(alias.address, 'First');
    await send(alias.address, 'Second');

    const res = await download(user).expect(200);
    expect(res.headers['content-type']).toBe('application/zip');
    const files = await unzip(res.body);
    const names = Object.keys(files);
    expect(names).toEqual(expect.arrayContaining(['account.json', 'aliases.json']));
    expect(JSON.parse(files['account.json'].toString()).email).toBe(user.email);
    expect(files['account.json'].toString()).not.toMatch(/password|tokenHash/);
    expect(JSON.parse(files['aliases.json'].toString())).toMatchObject([
      { address: alias.address, state: 'active', emails: 2 },
    ]);
    const emails = names.filter((name) => name.startsWith(`${alias.address}/`) && name.endsWith('.eml'));
    expect(emails).toHaveLength(2);
    const parsed = await Promise.all(emails.map((name) => simpleParser(files[name])));
    expect(parsed.map((mail) => mail.subject).sort()).toEqual(['First', 'Second']);

    // Once per hour.
    await call(app, 'get', '/api/account/export', user).expect(429);
  });

  it('leaves no record with the user ID after deleting the account', async () => {
    const user = await createUser(app);
    const alias = await createAlias(user);
    await send(alias.address);
    await prisma.accountToken.create({
      data: {
        type: 'reset_password',
        tokenHash: `del${Date.now()}`.padEnd(64, '0'),
        userId: user.id,
        email: user.email,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const soon = new Date(Date.now() + 60_000);
    await prisma.inviteToken.create({
      data: { token: `made${Date.now()}`, expiresAt: soon, createdBy: user.id },
    });
    await prisma.inviteToken.create({
      data: { token: `used${Date.now()}`, expiresAt: soon, usedAt: new Date(), usedByUserId: user.id, email: user.email },
    });
    await login(app, user.email); // a second session
    const socket = connectSocket(app, user.cookie);
    expect(await outcome(socket)).toBe('connected');
    const disconnected = new Promise((resolve) => socket.once('disconnect', resolve));

    await call(app, 'delete', '/api/account', user).send({ password: 'wrong-password' }).expect(403);
    const res = await call(app, 'delete', '/api/account', user).send({ password: PASSWORD }).expect(204);
    expect(res.headers['set-cookie'][0]).toMatch(/Expires=Thu, 01 Jan 1970/);
    await disconnected;

    // Every column of every table, so that new tables are covered automatically.
    const columns = await prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type IN ('text', 'character varying', 'character')`;
    expect(columns.length).toBeGreaterThan(10);
    const found: string[] = [];
    for (const { table_name, column_name } of columns) {
      const [{ count }] = await prisma.$queryRawUnsafe<{ count: number }[]>(
        `SELECT count(*)::int AS count FROM "${table_name}" WHERE "${column_name}" = $1 OR "${column_name}" = $2`,
        user.id,
        user.email,
      );
      if (count) found.push(`${table_name}.${column_name}`);
    }
    expect(found).toEqual([]);
    expect(await prisma.alias.count({ where: { id: alias.id } })).toBe(0);
    expect(await prisma.usedAddress.count({ where: { address: alias.address } })).toBe(1);
    await call(app, 'get', '/api/aliases', user).expect(401);
  });

  it('keeps the last admin, and lets an admin delete others', async () => {
    const admin = await createUser(app);
    await prisma.user.updateMany({ data: { isMasterAdmin: false } });
    await prisma.user.update({ where: { id: admin.id }, data: { isMasterAdmin: true } });

    await call(app, 'delete', '/api/account', admin).send({ password: PASSWORD }).expect(400);
    await call(app, 'delete', `/api/admin/users/${admin.id}`, admin).expect(400);

    const other = await createUser(app);
    await createAlias(other);
    await call(app, 'delete', `/api/admin/users/${admin.id}`, other).expect(403);
    await call(app, 'delete', `/api/admin/users/${other.id}`, admin).expect(204);
    expect(await prisma.user.count({ where: { id: other.id } })).toBe(0);
    await call(app, 'delete', `/api/admin/users/${other.id}`, admin).expect(404);
  });

  it('serves the legal pages that exist, with the periods of the settings', async () => {
    const config = await request(app.getHttpServer()).get('/api/config').expect(200);
    expect(config.body).toMatchObject({ aliasGraceHours: 24, legal: { privacy: true, imprint: false } });
    expect(Math.abs(new Date(config.body.serverTime).getTime() - Date.now())).toBeLessThan(5000);

    const res = await request(app.getHttpServer()).get('/api/legal/privacy').expect(200);
    expect(res.body.markdown).toContain('24 hours after the address expired. Domain: test.local.');
    await request(app.getHttpServer()).get('/api/legal/imprint').expect(404);
    await request(app.getHttpServer()).get('/api/legal/..%2Fprivacy').expect(404);
  });
});
