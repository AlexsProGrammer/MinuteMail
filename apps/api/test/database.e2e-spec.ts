import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './setup';
import { PrismaService } from './../src/prisma/prisma.service';

describe('Database Integration (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get<PrismaService>(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should be connected to the database', async () => {
    expect(prisma).toBeDefined();
    // Verify connection by running a simple query
    const result = await prisma.$queryRaw`SELECT 1 as result`;
    expect(result).toBeDefined();
  });

  it('should have User, Alias, and Email models', async () => {
    // Verify that we can query each table without errors
    const userCount = await prisma.user.count();
    const aliasCount = await prisma.alias.count();
    const emailCount = await prisma.email.count();

    expect(userCount).toBeGreaterThanOrEqual(0);
    expect(aliasCount).toBeGreaterThanOrEqual(0);
    expect(emailCount).toBeGreaterThanOrEqual(0);
  });
});