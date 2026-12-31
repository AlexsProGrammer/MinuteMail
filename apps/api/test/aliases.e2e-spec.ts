import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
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

  it('creates an alias for one hour', async () => {
    const res = await call(app, 'post', '/api/aliases', user).expect(201);

    expect(res.body.address).toMatch(/@test\.local$/);
    expect(res.body.userId).toBe(user.id);
    expect(minutesUntil(res.body.expiresAt)).toBeGreaterThan(59);
    expect(minutesUntil(res.body.expiresAt)).toBeLessThan(61);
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
    await call(app, 'get', `/api/aliases/check/${'x'.repeat(21)}`, user).expect(400);
    await call(app, 'delete', '/api/emails', user).send({ ids: [] }).expect(400);
    await call(app, 'delete', '/api/emails', user).send({ ids: ['nonsense'] }).expect(400);
    await call(app, 'delete', '/api/emails', user)
      .send({ ids: Array(101).fill(alias.id) })
      .expect(400);
    await call(app, 'patch', `/api/emails/${alias.id}/read`, user).send({ isRead: 'yes' }).expect(400);
    await call(app, 'get', '/api/invites/validate/nonsense').expect(400);
    await call(app, 'post', '/api/auth/verify-email').send({ token: 'nonsense' }).expect(400);
  });

  it('answers invalid JSON without internal details', async () => {
    const res = await call(app, 'post', '/api/aliases', user)
      .set('Content-Type', 'application/json')
      .send('{"slug":')
      .expect(400);
    expect(JSON.stringify(res.body)).not.toContain('node_modules');
  });
});
