import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { EmailSenderService } from './../src/modules/email-sender/email-sender.service';
import { PrismaService } from './../src/prisma/prisma.service';
import { catchMail } from './mail';
import { call, createApp, createUser, login, PASSWORD, randomIp, TestUser } from './setup';

describe('Invites (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let mail: Awaited<ReturnType<typeof catchMail>>;
  let admin: TestUser;

  beforeAll(async () => {
    mail = await catchMail();
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await createUser(app);
    await prisma.user.update({ where: { id: admin.id }, data: { isMasterAdmin: true } });
  });

  afterAll(async () => {
    await app.close();
    await mail.close();
  });

  const invite = async (email?: string) =>
    (await call(app, 'post', '/api/invites', admin).send({ email }).expect(201)).body;
  const register = (email: string, token: string) =>
    call(app, 'post', `/api/auth/register?invite=${token}`)
      .set('X-Forwarded-For', randomIp())
      .send({ email, password: PASSWORD });
  const address = () => `invited_${Date.now()}_${Math.random().toString(16).slice(2)}@example.com`;
  const find = (email: string) => prisma.user.findUnique({ where: { email } });

  it('creates one account with 10 simultaneous registrations', async () => {
    const { token } = await invite();
    const emails = Array.from({ length: 10 }, address);

    const results = await Promise.all(emails.map((email) => register(email, token)));

    expect(results.map((r) => r.status).sort()).toEqual([201, ...Array(9).fill(400)]);
    expect(await prisma.user.count({ where: { email: { in: emails } } })).toBe(1);
    const used = await prisma.inviteToken.findUnique({ where: { token } });
    const created = await prisma.user.findFirst({ where: { email: { in: emails } } });
    expect(used.usedByUserId).toBe(created.id);
  });

  it('stays valid when the account cannot be created', async () => {
    const { token } = await invite();

    await register(admin.email, token).expect(409);

    expect((await prisma.inviteToken.findUnique({ where: { token } })).usedAt).toBeNull();
    await register(address(), token).expect(201);
  });

  it('verifies the account of an emailed invite, whatever the case of the address', async () => {
    const email = address();
    const created = await invite(email.toUpperCase());
    expect(created).toMatchObject({ email, emailSent: true });
    const token = await mail.token(email);

    await register(address(), token).expect(400);
    await register(email.replace('invited', 'Invited'), token).expect(201);

    expect(await find(email)).toMatchObject({ emailVerified: true });
    await login(app, email);
  });

  it('says when the invite email could not be sent, and does not verify then', async () => {
    const sender = app.get(EmailSenderService);
    const failing = jest.spyOn(sender, 'sendInviteEmail').mockRejectedValueOnce(new Error('down'));
    const email = address();

    const created = await invite(email);

    expect(created.emailSent).toBe(false);
    await register(email, created.token).expect(201);
    expect(await find(email)).toMatchObject({ emailVerified: false });
    failing.mockRestore();
  });
});
