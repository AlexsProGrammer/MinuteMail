import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { UserThrottlerGuard } from './../src/modules/rate-limit/user-throttler.guard';
import { call, createApp, createUser, TestUser } from './setup';

const minutesUntil = (date: string) => (new Date(date).getTime() - Date.now()) / 1000 / 60;

describe('Aliases System (E2E)', () => {
  let app: NestExpressApplication;
  let user: TestUser;

  beforeAll(async () => {
    app = await createApp();
    user = await createUser(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('counts the lifetime from creation and from every extension', async () => {
    const owner = await createUser(app);
    const { body: alias } = await call(app, 'post', '/api/aliases', owner).expect(201);
    expect(alias.lifetimeStartedAt).toBe(alias.createdAt);

    const { body: extended } = await call(app, 'patch', `/api/aliases/${alias.id}/extend`, owner)
      .send({ duration: '1hour' })
      .expect(200);
    expect(new Date(extended.lifetimeStartedAt).getTime()).toBeGreaterThan(new Date(alias.lifetimeStartedAt).getTime());
  });

  it('creates an alias for one hour', async () => {
    const res = await call(app, 'post', '/api/aliases', user).expect(201);

    expect(res.body.address).toMatch(/@test\.local$/);
    expect(res.body.userId).toBe(user.id);
    expect(minutesUntil(res.body.expiresAt)).toBeGreaterThan(59);
    expect(minutesUntil(res.body.expiresAt)).toBeLessThan(61);
  });

  it.each([
    ['10min', 10],
    ['1hour', 60],
    ['1day', 24 * 60],
    ['1week', 7 * 24 * 60],
  ])('creates an alias for %s', async (duration, minutes) => {
    const res = await call(app, 'post', '/api/aliases', await createUser(app)).send({ duration }).expect(201);
    expect(minutesUntil(res.body.expiresAt)).toBeGreaterThan(minutes - 1);
    expect(minutesUntil(res.body.expiresAt)).toBeLessThanOrEqual(minutes);
  });

  it('refuses other lifetimes at creation', async () => {
    for (const duration of ['1month', '2hours', 5]) {
      await call(app, 'post', '/api/aliases', user).send({ duration }).expect(400);
    }
  });

  it('lists the aliases of the user only', async () => {
    const res = await call(app, 'get', '/api/aliases', user).expect(200);
    expect(res.body).toHaveLength(1);

    const other = await call(app, 'get', '/api/aliases', await createUser(app)).expect(200);
    expect(other.body).toEqual([]);
  });

  it('validates the input', async () => {
    const { body: alias } = await call(app, 'post', '/api/aliases', user).expect(201);

    await call(app, 'post', '/api/aliases', user).send({ slug: 'ok', userId: 'x' }).expect(400);
    const long = await call(app, 'get', `/api/aliases/check/${'x'.repeat(21)}`, user).expect(200);
    expect(long.body).toEqual({ available: false, reason: 'invalid' });
    await call(app, 'delete', '/api/emails', user).send({ ids: [] }).expect(400);
    await call(app, 'delete', '/api/emails', user).send({ ids: ['nonsense'] }).expect(400);
    await call(app, 'delete', '/api/emails', user)
      .send({ ids: Array(101).fill(alias.id) })
      .expect(400);
    await call(app, 'patch', `/api/emails/${alias.id}/read`, user).send({ isRead: 'yes' }).expect(400);
    await call(app, 'get', '/api/invites/validate/nonsense').expect(400);
    await call(app, 'post', '/api/auth/verify-email').send({ token: 'nonsense' }).expect(400);
  });

  it('gives one of two simultaneous requests the name, the other a conflict', async () => {
    const [one, two] = [await createUser(app), await createUser(app)];
    for (const users of [[one, two], [one, one]]) {
      const slug = `twin${Math.floor(Math.random() * 1e9)}`;
      const answers = await Promise.all(users.map((u) => call(app, 'post', '/api/aliases', u).send({ slug })));
      expect(answers.map((res) => res.status).sort()).toEqual([201, 409]);
      expect(answers.find((res) => res.status === 409).body.message).toBe('This name is already taken');
      expect(await app.get(PrismaService).usedAddress.count({ where: { address: `${slug}@test.local` } })).toBe(1);
    }
  });

  it('never passes the limit, also with parallel requests', async () => {
    const unlimited = jest.spyOn(UserThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true);
    const busy = await createUser(app);
    const answers = await Promise.all(Array.from({ length: 60 }, () => call(app, 'post', '/api/aliases', busy)));
    unlimited.mockRestore();

    expect(answers.filter((res) => res.status === 201)).toHaveLength(50);
    expect(answers.filter((res) => res.status === 403)).toHaveLength(10);
    expect(await app.get(PrismaService).alias.count({ where: { userId: busy.id } })).toBe(50);
  }, 60_000);

  it('says why a name is not available', async () => {
    const check = async (slug: string) =>
      (await call(app, 'get', `/api/aliases/check/${slug}`, user).expect(200)).body;
    const slug = `gone${Math.floor(Math.random() * 1e9)}`;
    expect(await check(slug)).toEqual({ available: true });
    const { body: alias } = await call(app, 'post', '/api/aliases', user).send({ slug }).expect(201);
    expect(alias).toMatchObject({ unreadCount: 0, emailCount: 0, state: 'active' });
    expect(await check(slug)).toEqual({ available: false, reason: 'taken' });
    await call(app, 'delete', `/api/aliases/${alias.id}`, user).expect(200);
    expect(await check(slug)).toEqual({ available: false, reason: 'used' });
    expect(await check('admin')).toEqual({ available: false, reason: 'reserved' });
    expect(await check('a..b')).toEqual({ available: false, reason: 'invalid' });
  });

  it('pauses by value and keeps the unread count', async () => {
    const owner = await createUser(app);
    const { body: alias } = await call(app, 'post', '/api/aliases', owner).expect(201);
    await app.get(PrismaService).email.create({ data: { aliasId: alias.id, sender: 's@example.com' } });
    const pause = (paused: boolean) =>
      call(app, 'patch', `/api/aliases/${alias.id}/pause`, owner).send({ paused }).expect(200);

    for (let i = 0; i < 2; i++) {
      expect((await pause(true)).body).toMatchObject({ isPaused: true, unreadCount: 1, state: 'paused' });
    }
    expect((await pause(false)).body).toMatchObject({ isPaused: false, unreadCount: 1, state: 'active' });
    await call(app, 'patch', `/api/aliases/${alias.id}/pause`, owner).expect(400);
  });

  it('keeps a note of at most 60 characters', async () => {
    const owner = await createUser(app);
    const { body: alias } = await call(app, 'post', '/api/aliases', owner).send({ note: ' Shop ' }).expect(201);
    expect(alias.note).toBe('Shop');
    const note = (value: unknown) => call(app, 'patch', `/api/aliases/${alias.id}`, owner).send({ note: value });

    expect((await note('x'.repeat(60)).expect(200)).body.note).toHaveLength(60);
    await note('x'.repeat(61)).expect(400);
    await note(5).expect(400);
    await call(app, 'post', '/api/aliases', owner).send({ note: 'x'.repeat(61) }).expect(400);
    expect((await note('  ').expect(200)).body.note).toBeNull();
  });

  it('answers invalid JSON without internal details', async () => {
    const res = await call(app, 'post', '/api/aliases', user)
      .set('Content-Type', 'application/json')
      .send('{"slug":')
      .expect(400);
    expect(JSON.stringify(res.body)).not.toContain('node_modules');
  });
});
