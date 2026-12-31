import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { SessionsService } from './../src/modules/sessions/sessions.service';
import {
  call, connectSocket, createApp, createUser, login, ORIGIN, outcome, PASSWORD, randomIp, TestUser,
} from './setup';

const DAY = 24 * 60 * 60 * 1000;

describe('Login and sessions (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let sessions: SessionsService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    sessions = app.get(SessionsService);
  });

  afterAll(async () => {
    await app.close();
  });

  const me = async (user: TestUser) => (await call(app, 'get', '/api/auth/me', user).expect(200)).body.user;

  /** A second login of the same account. */
  const secondLogin = async (user: TestUser) => ({ ...user, cookie: await login(app, user.email) });

  /** An open socket of the session, with a promise that resolves once it is closed. */
  const openSocket = async (user: TestUser) => {
    const socket = connectSocket(app, user.cookie);
    expect(await outcome(socket)).toBe('connected');
    return { socket, closed: new Promise<string>((resolve) => socket.once('disconnect', resolve)) };
  };

  it('registers without returning the password', async () => {
    const res = await call(app, 'post', '/api/auth/register')
      .set('X-Forwarded-For', randomIp())
      .send({ email: `new_${Date.now()}@example.com`, password: PASSWORD })
      .expect(201);
    expect(res.body.password).toBeUndefined();
  });

  it('rejects invalid input with a list of the broken rules', async () => {
    const res = await call(app, 'post', '/api/auth/register')
      .set('X-Forwarded-For', randomIp())
      .send({ email: 'nonsense', password: 'x' })
      .expect(400);
    expect(res.body.code).toBe('validation');
    expect(res.body.errors.length).toBeGreaterThan(0);
  });

  it('logs in with an HttpOnly cookie and no token in the response', async () => {
    const user = await createUser(app);
    const res = await call(app, 'post', '/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);

    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^mm_session=[\w-]{43};/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(Object.keys(res.body)).toEqual(['user']);
    expect(JSON.stringify(res.body)).not.toContain(cookie.split(/[=;]/)[1]);

    const stored = await prisma.session.findMany({ where: { userId: user.id } });
    expect(stored.map((s) => s.tokenHash)).not.toContain(cookie.split(/[=;]/)[1]);
  });

  it('answers every failed login the same way', async () => {
    const locked = await createUser(app);
    await sessions.lockUser(locked.id);
    const known = await createUser(app);

    const attempts = [
      { email: 'unknown@example.com', password: PASSWORD },
      { email: known.email, password: 'wrong-password' },
      { email: locked.email, password: PASSWORD },
    ];
    for (const body of attempts) {
      const res = await call(app, 'post', '/api/auth/login')
        .set('X-Forwarded-For', randomIp())
        .send(body)
        .expect(401);
      expect(res.body.code).toBe('wrong_login');
    }

    await call(app, 'post', '/api/auth/login').send({ email: known.email, password: 'x'.repeat(73) }).expect(400);
    await call(app, 'post', '/api/auth/login').send({ email: ['a'], password: 1 }).expect(400);
  });

  it('answers /auth/me with null without a session', async () => {
    const res = await request(app.getHttpServer()).get('/api/auth/me').expect(200);
    expect(res.body).toEqual({ user: null });
  });

  it.each([
    ['older than 14 days', { expiresAt: new Date(Date.now() - 1000) }],
    ['unused for 3 days', { lastSeenAt: new Date(Date.now() - 3 * DAY - 1000) }],
  ])('ends a session that is %s', async (_, data) => {
    const user = await createUser(app);
    expect(await me(user)).toMatchObject({ id: user.id });
    const { socket, closed } = await openSocket(user);

    await prisma.session.updateMany({ where: { userId: user.id }, data });
    expect(await me(user)).toBeNull();

    await sessions.deleteExpired();
    expect(await closed).toBe('io server disconnect');
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
    socket.close();
  });

  it('ends one session at logout, for requests and sockets', async () => {
    const user = await createUser(app);
    const other = await secondLogin(user);
    const { closed } = await openSocket(user);
    const stays = await openSocket(other);

    await call(app, 'post', '/api/auth/logout', user).expect(204);

    expect(await closed).toBe('io server disconnect');
    await call(app, 'get', '/api/aliases', user).expect(401);
    await call(app, 'get', '/api/aliases', other).expect(200);
    expect(stays.socket.connected).toBe(true);
    expect(await outcome(connectSocket(app, user.cookie))).toBe('Unauthorized');
    stays.socket.close();
  });

  it('ends all sessions with "logout-all"', async () => {
    const user = await createUser(app);
    const other = await secondLogin(user);
    const { closed } = await openSocket(other);

    await call(app, 'post', '/api/auth/logout-all', user).expect(204);

    expect(await closed).toBe('io server disconnect');
    await call(app, 'get', '/api/aliases', user).expect(401);
    await call(app, 'get', '/api/aliases', other).expect(401);
  });

  it('ends the other sessions after a password change', async () => {
    const user = await createUser(app);
    const other = await secondLogin(user);
    const { closed } = await openSocket(other);

    await call(app, 'patch', '/api/settings/password', user)
      .send({ currentPassword: PASSWORD, newPassword: 'another-password' })
      .expect(200);

    expect(await closed).toBe('io server disconnect');
    await call(app, 'get', '/api/aliases', other).expect(401);
    await call(app, 'get', '/api/aliases', user).expect(200);
  });

  it('ends access at once when an account is locked', async () => {
    const user = await createUser(app);
    const { closed } = await openSocket(user);

    await sessions.lockUser(user.id);

    expect(await closed).toBe('io server disconnect');
    await call(app, 'get', '/api/aliases', user).expect(401);
  });

  it('refuses changes from a foreign or missing origin', async () => {
    const user = await createUser(app);
    const server = app.getHttpServer();

    await request(server).post('/api/aliases').set('Cookie', user.cookie).expect(403);
    for (const origin of ['https://evil.example', 'null', `${ORIGIN}.evil.example`]) {
      await request(server).post('/api/aliases').set('Cookie', user.cookie).set('Origin', origin).expect(403);
    }
    await request(server).get('/api/aliases').set('Cookie', user.cookie).expect(200);
  });

  it('refuses sockets without a session or from a foreign origin', async () => {
    const user = await createUser(app);

    expect(await outcome(connectSocket(app))).toBe('Unauthorized');
    expect(await outcome(connectSocket(app, 'mm_session=nonsense'))).toBe('Unauthorized');
    expect(await outcome(connectSocket(app, user.cookie, 'https://evil.example'))).not.toBe('connected');
    expect(await outcome(connectSocket(app, user.cookie, ''))).not.toBe('connected');
    expect(ORIGIN).toBeTruthy();
  });
});
