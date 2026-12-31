import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AdminBootstrapService } from './admin-bootstrap.service';

const PASSWORD = 'a-long-secret-password';

describe('AdminBootstrapService', () => {
  let prisma: any;
  let logged: string[];

  const run = (env: Record<string, string>) =>
    new AdminBootstrapService(prisma, { get: (key: string) => env[key] } as any).onApplicationBootstrap();

  const env = { ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: PASSWORD };

  beforeEach(() => {
    prisma = {
      user: {
        count: jest.fn(async () => 0),
        findUnique: jest.fn(async () => null),
        create: jest.fn(async () => ({})),
        update: jest.fn(),
      },
    };
    logged = [];
    for (const level of ['log', 'warn'] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation((message: string) => {
        logged.push(message);
      });
    }
  });

  afterEach(() => {
    expect(logged.join()).not.toContain(PASSWORD);
    jest.restoreAllMocks();
  });

  it('does nothing when an admin exists', async () => {
    prisma.user.count.mockResolvedValue(1);
    await run(env);

    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(logged).toEqual([]);
  });

  it('creates the admin from the environment', async () => {
    await run(env);

    const { data } = prisma.user.create.mock.calls[0][0];
    expect(data).toMatchObject({ email: 'owner@example.com', isMasterAdmin: true });
    expect(await bcrypt.compare(PASSWORD, data.password)).toBe(true);
  });

  it('does not promote an existing user', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: '1' });
    await run(env);

    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(logged.join()).toContain('admin:promote <email>');
    // The normal log never holds a complete address.
    expect(logged.join()).not.toContain('owner@example.com');
  });

  it('warns when the variables are missing', async () => {
    await run({ ADMIN_EMAIL: '', ADMIN_PASSWORD: '' });

    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(logged.join()).toContain('No admin account exists');
  });
});
