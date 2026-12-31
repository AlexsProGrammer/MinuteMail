import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { CleanupService } from './../src/modules/cleanup/cleanup.service';
import { PrismaService } from './../src/prisma/prisma.service';
import { RedisService } from './../src/modules/redis/redis.service';
import { call, createApp, createUser, TestUser } from './setup';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe('Cleanup (E2E)', () => {
  let app: NestExpressApplication;
  let cleanup: CleanupService;
  let prisma: PrismaService;
  let user: TestUser;

  beforeAll(async () => {
    app = await createApp();
    cleanup = app.get(CleanupService);
    prisma = app.get(PrismaService);
    user = await createUser(app);
  });

  afterAll(async () => {
    await app.close();
  });

  let number = 0;
  /** An alias with one email and its original, expiring relative to now. */
  const create = (expiresIn: number) => {
    const address = `cleanup${Date.now()}_${number++}@test.local`;
    return prisma.alias.create({
      data: {
        address,
        userId: user.id,
        expiresAt: new Date(Date.now() + expiresIn),
        emails: { create: { sender: 's@example.com', source: { create: { raw: Buffer.from('raw') } } } },
      },
      include: { emails: true },
    });
  };
  const exists = async (id: string) => !!(await prisma.alias.findUnique({ where: { id } }));

  it('keeps an alias readable and restorable for 23 hours after it expired', async () => {
    const alias = await create(-23 * HOUR);
    await cleanup.removeExpiredAliases();

    const res = await call(app, 'get', `/api/aliases/${alias.id}`, user).expect(200);
    expect(res.body.emailCount).toBe(1);
    await call(app, 'get', `/api/emails/${alias.emails[0].id}`, user).expect(200);
    const listed = await call(app, 'get', '/api/aliases', user).expect(200);
    expect(listed.body.map((a: { id: string }) => a.id)).toContain(alias.id);

    const restored = await call(app, 'patch', `/api/aliases/${alias.id}/extend`, user).expect(200);
    expect(new Date(restored.body.expiresAt).getTime()).toBeGreaterThan(Date.now() + 59 * 60 * 1000);
  });

  it('removes an alias with its emails 25 hours after it expired', async () => {
    const alias = await create(-25 * HOUR);
    // Deleted from the outside already, before the job ran.
    await call(app, 'get', `/api/aliases/${alias.id}`, user).expect(404);
    await call(app, 'get', `/api/emails/${alias.emails[0].id}`, user).expect(404);
    await call(app, 'patch', `/api/aliases/${alias.id}/extend`, user).expect(404);

    expect(await cleanup.removeExpiredAliases()).toBeGreaterThanOrEqual(1);

    expect(await exists(alias.id)).toBe(false);
    expect(await prisma.email.count({ where: { aliasId: alias.id } })).toBe(0);
    expect(await prisma.emailSource.count({ where: { emailId: alias.emails[0].id } })).toBe(0);
    expect(await prisma.usedAddress.count({ where: { address: alias.address } })).toBe(1);
    await call(app, 'get', `/api/aliases/${alias.id}`, user).expect(404);
  });

  it('removes more than one portion', async () => {
    await prisma.alias.createMany({
      data: Array.from({ length: 150 }, (_, i) => ({
        address: `portion${Date.now()}_${i}@test.local`,
        userId: user.id,
        expiresAt: new Date(Date.now() - 2 * DAY),
      })),
    });
    expect(await cleanup.removeExpiredAliases()).toBeGreaterThanOrEqual(150);
    expect(await prisma.alias.count({ where: { expiresAt: { lt: new Date(Date.now() - DAY) } } })).toBe(0);
  });

  it('keeps or removes an alias as a whole when it is extended during a cleanup', async () => {
    for (let i = 0; i < 20; i++) {
      // Still readable for the request, already over for a job that runs a moment later.
      const alias = await create(-DAY + 2000);
      const [extended] = await Promise.all([
        call(app, 'patch', `/api/aliases/${alias.id}/extend`, user),
        cleanup.removeExpiredAliases(new Date(Date.now() + 10_000)),
      ]);
      const emails = await prisma.email.count({ where: { aliasId: alias.id } });
      if (extended.status === 200) {
        expect(await exists(alias.id)).toBe(true);
        expect(emails).toBe(1);
      } else {
        expect(extended.status).toBe(404);
        expect(await exists(alias.id)).toBe(false);
        expect(emails).toBe(0);
      }
    }
  });

  it('does nothing while another instance cleans up', async () => {
    const alias = await create(-25 * HOUR);
    const redis = app.get(RedisService).getClient();
    await redis.set('cleanup:aliases', 'another');

    expect(await cleanup.removeExpiredAliases()).toBe(0);
    expect(await exists(alias.id)).toBe(true);
    expect(await redis.get('cleanup:aliases')).toBe('another');

    await redis.del('cleanup:aliases');
    await cleanup.removeExpiredAliases();
    expect(await exists(alias.id)).toBe(false);
  });

  it('removes neither aliases nor invites until it is enabled', async () => {
    const config = app.get(ConfigService);
    const alias = await create(-25 * HOUR);
    const invite = await prisma.inviteToken.create({
      data: { token: `off${Date.now()}`, expiresAt: new Date(Date.now() - 31 * DAY) },
    });
    const get = config.get.bind(config);
    config.get = ((key: string) => (key === 'CLEANUP_ENABLED' ? false : get(key))) as typeof config.get;
    try {
      await cleanup.removeExpiredAliases();
      await cleanup.removeOldTokens();
    } finally {
      config.get = get;
    }
    expect(await exists(alias.id)).toBe(true);
    expect(await prisma.inviteToken.count({ where: { id: invite.id } })).toBe(1);
  });

  it('removes account links after 7 days and invites after 30', async () => {
    const token = (name: string, expiresAgo: number, usedAgo?: number) =>
      prisma.accountToken.create({
        data: {
          type: 'reset_password',
          tokenHash: `${name}${Date.now()}`.padEnd(64, '0'),
          userId: user.id,
          email: user.email,
          expiresAt: new Date(Date.now() - expiresAgo),
          usedAt: usedAgo === undefined ? null : new Date(Date.now() - usedAgo),
        },
      });
    const invite = (name: string, expiresAgo: number, usedAgo?: number) =>
      prisma.inviteToken.create({
        data: {
          token: `${name}${Date.now()}`,
          expiresAt: new Date(Date.now() - expiresAgo),
          usedAt: usedAgo === undefined ? null : new Date(Date.now() - usedAgo),
        },
      });
    const old = [await token('a', 8 * DAY), await token('b', -DAY, 8 * DAY)];
    const recent = await token('c', 6 * DAY);
    const oldInvites = [await invite('d', 31 * DAY), await invite('e', -DAY, 31 * DAY)];
    const recentInvite = await invite('f', 29 * DAY);

    await cleanup.removeOldTokens();

    const tokens = await prisma.accountToken.findMany({
      where: { id: { in: [...old, recent].map((t) => t.id) } },
    });
    expect(tokens.map((t) => t.id)).toEqual([recent.id]);
    const invites = await prisma.inviteToken.findMany({
      where: { id: { in: [...oldInvites, recentInvite].map((i) => i.id) } },
    });
    expect(invites.map((i) => i.id)).toEqual([recentInvite.id]);
  });
});
