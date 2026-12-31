import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { LoginLimiter } from './../src/modules/rate-limit/login-limiter.service';
import { RedisService } from './../src/modules/redis/redis.service';
import { call, createApp, createUser, PASSWORD, randomIp } from './setup';

describe('Rate Limiting (E2E)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const attempt = (email: string, password: string, ip: string) =>
    call(app, 'post', '/api/auth/login').set('X-Forwarded-For', ip).send({ email, password });

  it('blocks the 11th wrong password, per address behind the proxy', async () => {
    const { email } = await createUser(app);
    const ip = randomIp();

    for (let i = 0; i < 10; i++) await attempt(email, 'wrong-password', ip).expect(401);
    await attempt(email, 'wrong-password', ip).expect(429);
    await attempt(email, PASSWORD, ip).expect(429);
    // Upper case does not give a second set of attempts.
    await attempt(email.toUpperCase(), 'wrong-password', ip).expect(429);

    await attempt(email, PASSWORD, randomIp()).expect(200);
  });

  it('does not count successful logins', async () => {
    const { email } = await createUser(app);
    const ip = randomIp();
    for (let i = 0; i < 12; i++) await attempt(email, PASSWORD, ip).expect(200);
  });

  it('blocks an address after 50 failures on different accounts', async () => {
    const ip = randomIp();
    for (let i = 0; i < 50; i++) await attempt(`nobody${i}@example.com`, 'wrong-password', ip).expect(401);
    await attempt('one-more@example.com', 'wrong-password', ip).expect(429);
  });

  it('allows 5 registrations per hour and address', async () => {
    const ip = randomIp();
    const register = () =>
      call(app, 'post', '/api/auth/register')
        .set('X-Forwarded-For', ip)
        .send({ email: `limit_${Math.random()}@example.com`, password: PASSWORD });

    for (let i = 0; i < 5; i++) await register().expect(201);
    await register().expect(429);
  });

  it('allows 10 new aliases per minute and user', async () => {
    const user = await createUser(app);
    for (let i = 0; i < 10; i++) await call(app, 'post', '/api/aliases', user).expect(201);
    await call(app, 'post', '/api/aliases', user).set('X-Forwarded-For', randomIp()).expect(429);
    await call(app, 'post', '/api/aliases', await createUser(app)).expect(201);
  });

  it('keeps counting logins while Redis is down, and lets other requests pass', async () => {
    const user = await createUser(app);
    const redis = app.get(RedisService);
    const down = jest.spyOn(redis, 'getReadyClient').mockImplementation(() => {
      throw new Error('down');
    });

    const limiter = app.get(LoginLimiter);
    for (let i = 0; i < 10; i++) await limiter.attempt('memory@example.com', '198.51.100.1');
    await expect(limiter.attempt('memory@example.com', '198.51.100.1')).rejects.toMatchObject({ status: 429 });
    for (let i = 0; i < 12; i++) await call(app, 'post', '/api/aliases', user).expect(201);

    down.mockRestore();
  });
});
