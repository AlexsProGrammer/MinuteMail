import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { call, createApp, createUser, login, PASSWORD, randomIp } from './setup';

describe('Account rules (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  const register = (email: string, password = PASSWORD) =>
    call(app, 'post', '/api/auth/register').set('X-Forwarded-For', randomIp()).send({ email, password });

  it('stores addresses in lower case and accepts any case at the login', async () => {
    const name = `Mixed_${Date.now()}`;
    await register(`${name}@Example.COM`).expect(201);

    expect(await prisma.user.count({ where: { email: `${name}@example.com`.toLowerCase() } })).toBe(1);
    await login(app, `${name.toUpperCase()}@example.com`);
  });

  it('wants 10 characters and at most 72 bytes for a new password', async () => {
    await register('short@example.com', '123456789').expect(400);
    await register('long@example.com', 'ü'.repeat(37)).expect(400);

    const user = await createUser(app);
    await call(app, 'patch', '/api/settings/password', user)
      .send({ currentPassword: PASSWORD, newPassword: 'short' })
      .expect(400);
  });

  it('refuses a temporary address of this service', async () => {
    await register('someone@TEST.local').expect(400);
  });

  it('answers a taken address like a free one', async () => {
    const user = await createUser(app);
    const fresh = await register(`free_${Date.now()}@example.com`).expect(201);
    const taken = await register(user.email.toUpperCase(), 'another-password').expect(201);

    expect(taken.body).toEqual(fresh.body);
    expect(await prisma.user.count({ where: { email: user.email } })).toBe(1);
    await login(app, user.email);
  });
});
