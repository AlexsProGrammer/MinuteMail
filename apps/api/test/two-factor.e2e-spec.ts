import { execFileSync } from 'child_process';
import * as path from 'path';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import { Secret, TOTP } from 'otpauth';
import * as request from 'supertest';
import { PrismaService } from './../src/prisma/prisma.service';
import {
  call, connectSocket, createApp, createUser, login, ORIGIN, outcome, PASSWORD, randomIp, TestUser,
} from './setup';

/** A code of the authenticator app; "offset" counts steps of 30 seconds. */
const totp = (secret: string, offset = 0) =>
  new TOTP({ secret: Secret.fromBase32(secret) }).generate({ timestamp: Date.now() + offset * 30_000 });
const wrong = (secret: string) => {
  const valid = [-1, 0, 1, 2].map((offset) => totp(secret, offset));
  return ['000000', '111111', '222222', '333333', '444444'].find((code) => !valid.includes(code));
};

describe('Two-factor login (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  /** An account with two-factor login, and the session that set it up. */
  async function enrolled() {
    const user = await createUser(app);
    const { secret } = (await call(app, 'post', '/api/settings/2fa/setup', user).send({ password: PASSWORD }).expect(200)).body;
    // The step before the current one, so that the current one is left for a login.
    const enabled = await call(app, 'post', '/api/settings/2fa/enable', user).send({ code: totp(secret, -1) }).expect(200);
    return { user, secret, recovery: enabled.body.recoveryCodes as string[] };
  }

  /** The first step of a login. Returns the cookie of the preliminary session. */
  async function passwordStep(email: string): Promise<string> {
    const res = await call(app, 'post', '/api/auth/login')
      .set('X-Forwarded-For', randomIp())
      .send({ email, password: PASSWORD })
      .expect(200);
    expect(res.body).toEqual({ twoFactorRequired: true });
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatch(/^mm_2fa=[\w-]{43};.*HttpOnly/);
    return cookies[0].split(';')[0];
  }

  const codeStep = (cookie: string, code: string) =>
    call(app, 'post', '/api/auth/login/2fa').set('Cookie', cookie).set('X-Forwarded-For', randomIp()).send({ code });

  const sessionsOf = (user: TestUser) => prisma.session.count({ where: { userId: user.id } });

  it('asks for the password, stores the secret encrypted and only hashes of the codes', async () => {
    const user = await createUser(app);
    await call(app, 'post', '/api/settings/2fa/setup', user).send({ password: 'wrong-password' }).expect(403);
    await call(app, 'post', '/api/settings/2fa/enable', user).send({ code: '123456' }).expect(400);

    const setup = await call(app, 'post', '/api/settings/2fa/setup', user).send({ password: PASSWORD }).expect(200);
    const { secret, uri } = setup.body;
    expect(uri).toContain(`secret=${secret}`);
    // Not on yet: the password alone still logs in.
    await login(app, user.email);

    await call(app, 'post', '/api/settings/2fa/enable', user).send({ code: wrong(secret) }).expect(403);
    const enabled = await call(app, 'post', '/api/settings/2fa/enable', user).send({ code: totp(secret) }).expect(200);
    const codes: string[] = enabled.body.recoveryCodes;
    expect(new Set(codes).size).toBe(10);

    const stored = await prisma.user.findUnique({ where: { id: user.id }, include: { recoveryCodes: true } });
    const dump = JSON.stringify(stored);
    expect(dump).not.toContain(secret);
    for (const code of codes) expect(dump).not.toContain(code);

    const profile = (await call(app, 'get', '/api/settings/profile', user).expect(200)).body;
    expect(profile).toMatchObject({ twoFactorEnabled: true, recoveryCodesLeft: 10 });
    expect(JSON.stringify(profile)).not.toContain('totp');
    await call(app, 'post', '/api/settings/2fa/setup', user).send({ password: PASSWORD }).expect(400);
  });

  it('ends the other sessions when it is switched on', async () => {
    const user = await createUser(app);
    const other = { ...user, cookie: await login(app, user.email) };
    const { secret } = (await call(app, 'post', '/api/settings/2fa/setup', user).send({ password: PASSWORD })).body;
    await call(app, 'post', '/api/settings/2fa/enable', user).send({ code: totp(secret) }).expect(200);
    await call(app, 'get', '/api/aliases', other).expect(401);
    await call(app, 'get', '/api/aliases', user).expect(200);
  });

  it('gives no access with the password alone: every route and the sockets refuse', async () => {
    const { user } = await enrolled();
    await prisma.user.update({ where: { id: user.id }, data: { isMasterAdmin: true } });
    const challenge = await passwordStep(user.email);
    // Also not if the token is passed off as that of a session.
    const disguised = challenge.replace('mm_2fa', 'mm_session');

    const routes: [string, string][] = (app.getHttpAdapter().getInstance() as any).router.stack
      .filter((layer: any) => layer.route)
      .flatMap((layer: any) => Object.keys(layer.route.methods).map((method) => [method, layer.route.path]));
    const open = /^\/api\/(auth\/(login|me|register|forgot-password|reset-password|verify-email)|config|legal|status|invites\/validate)/;
    const closed = routes.filter(([, url]) => !open.test(url));
    expect(closed.length).toBeGreaterThan(25);
    for (const prefix of ['/api/account/export', '/api/admin/users', '/api/settings/2fa/disable']) {
      expect(closed.map(([, url]) => url)).toContain(prefix);
    }
    for (const cookie of [challenge, disguised]) {
      for (const [method, url] of closed) {
        const res = await request(app.getHttpServer())[method as 'get'](url.replace(/:\w+/g, user.id))
          .set('Origin', ORIGIN)
          .set('Cookie', cookie);
        expect([method, url, res.status]).toEqual([method, url, 401]);
      }
      const me = await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', cookie).expect(200);
      expect(me.body).toEqual({ user: null });
      expect(await outcome(connectSocket(app, cookie))).toBe('Unauthorized');
    }
  });

  it('logs in with a code, which works only once', async () => {
    const { user, secret } = await enrolled();
    const code = totp(secret);
    const first = await codeStep(await passwordStep(user.email), code).expect(200);
    expect(first.body.user.id).toBe(user.id);
    const cookies = first.headers['set-cookie'] as unknown as string[];
    const session = cookies.find((cookie) => cookie.startsWith('mm_session=')).split(';')[0];
    await call(app, 'get', '/api/aliases', { ...user, cookie: session }).expect(200);

    const again = await codeStep(await passwordStep(user.email), code).expect(403);
    expect(again.body.code).toBe('wrong_code');
    // Neither does the code of an earlier step.
    await codeStep(await passwordStep(user.email), totp(secret, -1)).expect(403);
  });

  it('accepts a code once when sent at the same moment, over one or two logins', async () => {
    const { user, secret, recovery } = await enrolled();
    for (const code of [totp(secret), recovery[0]]) {
      const challenges = await Promise.all([passwordStep(user.email), passwordStep(user.email)]);
      const before = await sessionsOf(user);
      const results = await Promise.all(challenges.map((challenge) => codeStep(challenge, code)));
      expect(results.map((res) => res.status).sort()).toEqual([200, 403]);
      expect(await sessionsOf(user)).toBe(before + 1);
    }

    // One preliminary session with two valid codes gives one session and burns one code.
    const challenge = await passwordStep(user.email);
    const before = await sessionsOf(user);
    const results = await Promise.all([codeStep(challenge, recovery[1]), codeStep(challenge, recovery[2])]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 401]);
    expect(await sessionsOf(user)).toBe(before + 1);
    expect(await prisma.recoveryCode.count({ where: { userId: user.id, usedAt: null } })).toBe(8);
  });

  it('accepts each recovery code once, however it is typed', async () => {
    const { user, recovery } = await enrolled();
    const typed = recovery[0].toUpperCase().replace(/-/g, ' ');
    await codeStep(await passwordStep(user.email), typed).expect(200);
    await codeStep(await passwordStep(user.email), recovery[0]).expect(403);
  });

  it('allows 5 attempts per preliminary session, also sent at once', async () => {
    const { user, secret } = await enrolled();
    const challenge = await passwordStep(user.email);
    const results = await Promise.all(Array.from({ length: 8 }, () => codeStep(challenge, wrong(secret))));
    expect(results.filter((res) => res.body.code === 'wrong_code')).toHaveLength(5);
    expect(results.filter((res) => res.body.code === 'challenge_expired')).toHaveLength(3);
    const late = await codeStep(challenge, totp(secret)).expect(401);
    expect(late.body.code).toBe('challenge_expired');
  });

  it('limits wrong codes per account across preliminary sessions', async () => {
    const { user, secret } = await enrolled();
    for (let round = 0; round < 2; round++) {
      const challenge = await passwordStep(user.email);
      for (let i = 0; i < 5; i++) await codeStep(challenge, wrong(secret)).expect(403);
    }
    const res = await codeStep(await passwordStep(user.email), totp(secret)).expect(429);
    expect(res.body.code).toBe('too_many_codes');
  });

  it('lets a preliminary session expire', async () => {
    const { user, secret } = await enrolled();
    const challenge = await passwordStep(user.email);
    await prisma.loginChallenge.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date() } });
    await codeStep(challenge, totp(secret)).expect(401);
    await codeStep('mm_2fa=nonsense', totp(secret)).expect(401);
    await call(app, 'post', '/api/auth/login/2fa').send({ code: totp(secret) }).expect(401);
  });

  it('keeps it on after a password reset, which also ends preliminary sessions', async () => {
    const { user, secret } = await enrolled();
    const challenge = await passwordStep(user.email);

    const { createToken } = await import('./../src/modules/account-tokens/token-hash');
    const { token, tokenHash } = createToken();
    await prisma.accountToken.create({
      data: { type: 'reset_password', tokenHash, userId: user.id, email: user.email, expiresAt: new Date(Date.now() + 60_000) },
    });
    const reset = await call(app, 'post', '/api/auth/reset-password').send({ token, password: PASSWORD }).expect(204);
    expect(reset.headers['set-cookie']).toBeUndefined();

    await codeStep(challenge, totp(secret)).expect(401);
    await passwordStep(user.email);
  });

  it('refuses the code of a locked account', async () => {
    const { user, secret } = await enrolled();
    const challenge = await passwordStep(user.email);
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
    await codeStep(challenge, totp(secret)).expect(401);
  });

  it('is switched off only with the password and a code', async () => {
    const { user, secret, recovery } = await enrolled();
    const disable = (password: string, code: string) =>
      call(app, 'post', '/api/settings/2fa/disable', user).send({ password, code });
    await disable('wrong-password', recovery[0]).expect(403);
    await disable(PASSWORD, wrong(secret)).expect(403);
    await disable(PASSWORD, recovery[0]).expect(204);
    await login(app, user.email);
    expect(await prisma.recoveryCode.count({ where: { userId: user.id } })).toBe(0);
  });

  it('is switched off from the command line', async () => {
    const { user } = await enrolled();
    const root = path.resolve(__dirname, '..');
    execFileSync(path.join(root, 'node_modules/.bin/tsx'), ['prisma/admin-reset-2fa.ts', user.email.toUpperCase()], {
      cwd: root,
    });
    await call(app, 'get', '/api/aliases', user).expect(401);
    await login(app, user.email);
  });

  describe('with changed settings', () => {
    const changed: string[] = [];
    let original: (key: string) => unknown;

    /** As if the server had been started with these settings. */
    const set = (values: Record<string, unknown>) => {
      const config = app.get(ConfigService);
      original ??= config.get.bind(config);
      changed.push(...Object.keys(values));
      config.get = ((key: string) => (key in values ? values[key] : original(key))) as never;
    };
    afterEach(() => {
      app.get(ConfigService).get = original as never;
    });

    it('closes the admin area to admins without it if ADMIN_REQUIRE_2FA is set', async () => {
      const plain = await createUser(app);
      const { user: protectedAdmin } = await enrolled();
      await prisma.user.updateMany({
        where: { id: { in: [plain.id, protectedAdmin.id] } },
        data: { isMasterAdmin: true },
      });
      await call(app, 'get', '/api/admin/users', plain).expect(200);

      set({ ADMIN_REQUIRE_2FA: true });
      for (const url of ['/api/admin/users', '/api/admin/overview', '/api/invites']) {
        const res = await call(app, 'get', url, plain).expect(403);
        expect(res.body.code).toBe('two_factor_required');
      }
      await call(app, 'get', '/api/admin/users', protectedAdmin).expect(200);
      // Setting it up is still possible.
      await call(app, 'post', '/api/settings/2fa/setup', plain).send({ password: PASSWORD }).expect(200);
    });

    it('works as before without ENCRYPTION_KEY, and fails closed for accounts that have it', async () => {
      const { user, secret, recovery } = await enrolled();
      const plain = await createUser(app);
      set({ ENCRYPTION_KEY: undefined });

      await login(app, plain.email);
      const res = await call(app, 'post', '/api/settings/2fa/setup', plain).send({ password: PASSWORD }).expect(400);
      expect(res.body.code).toBe('two_factor_unavailable');
      const profile = await call(app, 'get', '/api/settings/profile', plain).expect(200);
      expect(profile.body).toMatchObject({ twoFactorAvailable: false, twoFactorEnabled: false });

      const challenge = await passwordStep(user.email);
      const code = await codeStep(challenge, totp(secret)).expect(400);
      expect(code.body.code).toBe('two_factor_unavailable');
      await codeStep(challenge, recovery[0]).expect(200);
    });
  });
});
