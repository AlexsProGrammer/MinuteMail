import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { catchMail } from './mail';
import { call, createApp, createUser, TestUser } from './setup';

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
});
