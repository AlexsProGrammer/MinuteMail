import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { CleanupService } from './../src/modules/cleanup/cleanup.service';
import { PrismaService } from './../src/prisma/prisma.service';
import { createApp } from './setup';

describe('Cleanup Service (E2E)', () => {
  let app: NestExpressApplication;
  let cleanupService: CleanupService;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    cleanupService = app.get(CleanupService);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should soft-delete expired aliases', async () => {
    const { id: userId } = await prisma.user.create({
      data: { email: `cleanup_${Date.now()}@example.com`, password: 'unused' },
    });
    const create = (name: string, expiresIn: number) =>
      prisma.alias.create({
        data: {
          address: `${name}_${Date.now()}@test.local`,
          userId,
          isActive: true,
          expiresAt: new Date(Date.now() + expiresIn),
        },
      });
    const expired = await create('expired', -10000);
    const active = await create('active', 100000);

    await cleanupService.handleExpiredAliases();

    expect((await prisma.alias.findUnique({ where: { id: expired.id } })).isActive).toBe(false);
    expect((await prisma.alias.findUnique({ where: { id: active.id } })).isActive).toBe(true);
  });
});
