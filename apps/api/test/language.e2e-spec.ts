import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { MAIL_TEXTS } from './../src/modules/email-sender/mail-texts';
import { catchMail } from './mail';
import { call, createApp, createUser, randomIp, TestUser } from './setup';

describe('Languages (E2E)', () => {
  let app: NestExpressApplication;
  let mail: Awaited<ReturnType<typeof catchMail>>;

  beforeAll(async () => {
    mail = await catchMail();
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
    await mail.close();
  });

  const choose = (user: TestUser, language: unknown) =>
    call(app, 'patch', '/api/settings/preferences', user).send({ language });
  const me = async (user: TestUser) => (await call(app, 'get', '/api/auth/me', user).expect(200)).body.user;
  const sendVerification = (user: TestUser, header: string) =>
    call(app, 'post', '/api/settings/send-verification', user).set('Accept-Language', header).expect(202);
  const received = async (user: TestUser) => {
    await mail.token(user.email);
    return mail.to(user.email)[0];
  };

  it('stores the language in the account, and goes back to that of the browser', async () => {
    const user = await createUser(app);
    expect(await me(user)).toMatchObject({ language: null });
    await choose(user, 'de').expect(204);
    expect(await me(user)).toMatchObject({ language: 'de' });
    const profile = await call(app, 'get', '/api/settings/profile', user).expect(200);
    expect(profile.body.language).toBe('de');
    await choose(user, null).expect(204);
    expect(await me(user)).toMatchObject({ language: null });
  });

  it('refuses a language it has no texts for', async () => {
    const user = await createUser(app);
    const res = await choose(user, 'fr').expect(400);
    expect(res.body).toMatchObject({ code: 'validation', errors: [{ field: 'language', rule: 'isIn' }] });
    await call(app, 'patch', '/api/settings/preferences', user).send({}).expect(400);
  });

  it('writes emails in the language of the account', async () => {
    const user = await createUser(app);
    await choose(user, 'de').expect(204);
    await sendVerification(user, 'en');
    const sent = await received(user);
    expect(sent.subject).toBe(MAIL_TEXTS.de.verification.subject);
    expect(sent.html).toContain('24 Stunden');
  });

  it('writes emails in the language of the browser without a choice', async () => {
    const user = await createUser(app);
    await sendVerification(user, 'de-AT,de;q=0.9,en;q=0.8');
    expect((await received(user)).subject).toBe(MAIL_TEXTS.de.verification.subject);
  });

  it('falls back to English', async () => {
    const user = await createUser(app);
    await sendVerification(user, 'fr-FR');
    expect((await received(user)).subject).toBe(MAIL_TEXTS.en.verification.subject);
  });

  it('writes a password reset link in the stored language', async () => {
    const user = await createUser(app);
    await choose(user, 'de').expect(204);
    await call(app, 'post', '/api/auth/forgot-password')
      .set('X-Forwarded-For', randomIp())
      .set('Accept-Language', 'en')
      .send({ email: user.email })
      .expect(202);
    expect((await received(user)).subject).toBe(MAIL_TEXTS.de.passwordReset.subject);
  });

  it('answers errors of the framework with a code', async () => {
    const user = await createUser(app);
    const id = await call(app, 'get', '/api/emails/not-an-id', user).expect(400);
    expect(id.body).toEqual({ statusCode: 400, code: 'invalid_request' });
    const unknown = await call(app, 'get', '/api/nothing', user).expect(404);
    expect(unknown.body).toEqual({ statusCode: 404, code: 'not_found' });
  });
});
