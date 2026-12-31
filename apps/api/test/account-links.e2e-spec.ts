import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { catchMail } from './mail';
import { call, createApp, createUser, login, PASSWORD, randomIp, TestUser } from './setup';

describe('Links sent by email (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let mail: Awaited<ReturnType<typeof catchMail>>;

  beforeAll(async () => {
    mail = await catchMail();
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
    await mail.close();
  });

  /** Lets the waiting times pass. */
  const later = async (user: TestUser, seconds = 61) => {
    for (const token of await prisma.accountToken.findMany({ where: { userId: user.id } })) {
      await prisma.accountToken.update({
        where: { id: token.id },
        data: { createdAt: new Date(token.createdAt.getTime() - seconds * 1000) },
      });
    }
  };
  const verify = (token: string) => call(app, 'post', '/api/auth/verify-email').send({ token });
  const sendVerification = (user: TestUser) => call(app, 'post', '/api/settings/send-verification', user);
  const verified = async (user: TestUser) =>
    (await prisma.user.findUnique({ where: { id: user.id } })).emailVerified;

  it('verifies the address with the emailed link, and stores only its hash', async () => {
    const user = await createUser(app);
    const res = await sendVerification(user).expect(202);
    expect(res.body).toEqual({ retryAfter: 60 });
    const token = await mail.token(user.email);

    const stored = await prisma.accountToken.findMany({ where: { userId: user.id } });
    expect(stored.map((t) => t.tokenHash)).not.toContain(token);

    await verify(token).expect(204);
    expect(await verified(user)).toBe(true);
    await verify(token).expect(400);
  });

  it('works exactly once with 10 simultaneous requests', async () => {
    const user = await createUser(app);
    await sendVerification(user).expect(202);
    const token = await mail.token(user.email);

    const results = await Promise.all(Array.from({ length: 10 }, () => verify(token)));
    expect(results.map((r) => r.status).sort()).toEqual([204, ...Array(9).fill(400)]);
  });

  it('does not verify a new address with a link for the old one', async () => {
    const user = await createUser(app);
    await sendVerification(user).expect(202);
    const token = await mail.token(user.email);
    await prisma.user.update({ where: { id: user.id }, data: { email: `moved_${user.email}` } });

    await verify(token).expect(400);
    expect(await verified(user)).toBe(false);
  });

  it('rejects expired and replaced links', async () => {
    const user = await createUser(app);
    await sendVerification(user).expect(202);
    const first = await mail.token(user.email);
    await later(user);
    await sendVerification(user).expect(202);
    const second = await mail.token(user.email, 2);
    await verify(first).expect(400);

    await prisma.accountToken.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date() } });
    await verify(second).expect(400);
  });

  it('limits the emails per account and says how long to wait', async () => {
    const user = await createUser(app);
    await sendVerification(user).expect(202);
    const early = await sendVerification(user).expect(429);
    expect(early.body.retryAfter).toBeGreaterThan(0);
    expect(early.body.retryAfter).toBeLessThanOrEqual(60);

    for (let i = 1; i < 5; i++) {
      await later(user);
      await sendVerification(user).expect(202);
    }
    await later(user);
    const sixth = await sendVerification(user).expect(429);
    expect(sixth.body.retryAfter).toBeGreaterThan(60);
    expect(mail.to(user.email)).toHaveLength(5);
  });

  it('counts parallel requests one by one', async () => {
    const user = await createUser(app);
    const results = await Promise.all(Array.from({ length: 5 }, () => sendVerification(user)));
    expect(results.map((r) => r.status).sort()).toEqual([202, 429, 429, 429, 429]);
  });

  const changeEmail = (user: TestUser, newEmail: string, password = PASSWORD) =>
    call(app, 'post', '/api/settings/email', user).send({ newEmail, password });
  const profile = async (user: TestUser) =>
    (await call(app, 'get', '/api/settings/profile', user).expect(200)).body;
  const newAddress = () => `new_${Date.now()}_${Math.random().toString(16).slice(2)}@example.com`;

  it('changes the address only once the link is opened, and tells the old one', async () => {
    const user = await createUser(app);
    const address = newAddress();
    await changeEmail(user, address, 'wrong-password').expect(403);
    await changeEmail(user, address.toUpperCase()).expect(202);
    expect(await profile(user)).toMatchObject({ email: user.email, pendingEmail: address });

    await verify(await mail.token(address)).expect(204);

    expect(await profile(user)).toMatchObject({ email: address, emailVerified: true, pendingEmail: null });
    await login(app, address);
    for (let i = 0; i < 100 && mail.to(user.email).length === 0; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(mail.to(user.email)).toMatchObject([{ subject: 'Your email address was changed' }]);
  });

  it('cancels a pending change', async () => {
    const user = await createUser(app);
    const address = newAddress();
    await changeEmail(user, address).expect(202);
    const token = await mail.token(address);

    await call(app, 'delete', '/api/settings/email', user).expect(204);

    expect(await profile(user)).toMatchObject({ pendingEmail: null });
    await verify(token).expect(400);
  });

  it('refuses an address that was taken in the meantime', async () => {
    const user = await createUser(app);
    const address = newAddress();
    await changeEmail(user, address).expect(202);
    const token = await mail.token(address);
    await prisma.user.create({ data: { email: address, password: 'x' } });

    await verify(token).expect(400);
    expect(await profile(user)).toMatchObject({ email: user.email });
  });

  it('does not send more emails than allowed when the address is changed repeatedly', async () => {
    const user = await createUser(app);
    const addresses = Array.from({ length: 7 }, newAddress);
    const statuses: number[] = [];
    for (const address of addresses) {
      statuses.push((await changeEmail(user, address)).status);
      // Cancelling does not reset the limit.
      await call(app, 'delete', '/api/settings/email', user).expect(204);
      await later(user);
    }
    expect(statuses).toEqual([202, 202, 202, 202, 202, 429, 429]);
    expect(addresses.flatMap((address) => mail.to(address))).toHaveLength(5);
  });

  it('limits the emails to one address across accounts', async () => {
    const target = newAddress();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await changeEmail(await createUser(app), target)).status);
    expect(statuses).toEqual([202, 202, 202, 202, 202, 429]);
  });

  const forgot = (email: string) =>
    call(app, 'post', '/api/auth/forgot-password').set('X-Forwarded-For', randomIp()).send({ email });
  const reset = (token: string, password = 'a-new-password') =>
    call(app, 'post', '/api/auth/reset-password').send({ token, password });

  it('answers known and unknown addresses alike', async () => {
    const user = await createUser(app);
    const known = await forgot(user.email.toUpperCase()).expect(202);
    const unknown = await forgot(newAddress()).expect(202);
    expect(known.body).toEqual(unknown.body);
    await mail.token(user.email);
  });

  it('lets a user who forgot the password back in, and ends all sessions', async () => {
    const user = await createUser(app);
    await forgot(user.email).expect(202);
    const first = await mail.token(user.email);
    await later(user);
    await forgot(user.email).expect(202);
    const second = await mail.token(user.email, 2);

    await reset(first).expect(400);
    await reset(second, 'short').expect(400);
    await reset(second).expect(204);

    await call(app, 'get', '/api/aliases', user).expect(401);
    await login(app, user.email, 'a-new-password');
    await reset(second).expect(400);
  });

  it('uses a reset link once with 10 simultaneous requests', async () => {
    const user = await createUser(app);
    await forgot(user.email).expect(202);
    const token = await mail.token(user.email);

    const results = await Promise.all(Array.from({ length: 10 }, () => reset(token)));
    expect(results.map((r) => r.status).sort()).toEqual([204, ...Array(9).fill(400)]);
  });

  it('keeps a verification link from setting a password', async () => {
    const user = await createUser(app);
    await sendVerification(user).expect(202);
    await reset(await mail.token(user.email)).expect(400);
  });
});
