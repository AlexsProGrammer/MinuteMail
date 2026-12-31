import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { EmailSenderService } from './../src/modules/email-sender/email-sender.service';
import { PrismaService } from './../src/prisma/prisma.service';
import { call, createApp, createUser, TestUser } from './setup';

const HOUR = 60 * 60 * 1000;

describe('Alias lifetime and verification (E2E)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  /** Outgoing mail is not configured in the tests, unless a test says so. */
  const withOutgoingMail = () =>
    jest.spyOn(app.get(EmailSenderService), 'enabled', 'get').mockReturnValue(true);

  const newAlias = async (user: TestUser) =>
    (await call(app, 'post', '/api/aliases', user).expect(201)).body.id as string;
  const hoursLeft = async (user: TestUser, id: string) => {
    const res = await call(app, 'patch', `/api/aliases/${id}/extend`, user)
      .send({ duration: '1month' })
      .expect(200);
    return Math.round((new Date(res.body.expiresAt).getTime() - Date.now()) / HOUR);
  };
  const verify = (user: TestUser) =>
    app.get(PrismaService).user.update({ where: { id: user.id }, data: { emailVerified: true } });

  it('gives unverified users 24 hours at most, verified users 90 days', async () => {
    const mail = withOutgoingMail();
    const user = await createUser(app);
    const id = await newAlias(user);

    expect(await hoursLeft(user, id)).toBe(24);
    expect(await hoursLeft(user, id)).toBe(24);

    await verify(user);
    await hoursLeft(user, id);
    await hoursLeft(user, id);
    expect(await hoursLeft(user, id)).toBe(90 * 24);
    mail.mockRestore();
  });

  const createdHours = async (user: TestUser, duration: string) => {
    const res = await call(app, 'post', '/api/aliases', user).send({ duration }).expect(201);
    return (new Date(res.body.expiresAt).getTime() - Date.now()) / HOUR;
  };

  it('limits the lifetime chosen at creation for unverified users', async () => {
    const mail = withOutgoingMail();
    expect(await createdHours(await createUser(app), '1week')).toBeCloseTo(24, 1);
    mail.mockRestore();
  });

  it('has no such limit without outgoing mail', async () => {
    const user = await createUser(app);
    expect(await hoursLeft(user, await newAlias(user))).toBeGreaterThan(30 * 24 - 1);
  });

  it('never shortens an alias', async () => {
    const user = await createUser(app);
    const id = await newAlias(user);
    const before = await hoursLeft(user, id);

    const mail = withOutgoingMail();
    expect(await hoursLeft(user, id)).toBe(before);
    mail.mockRestore();
  });
});
