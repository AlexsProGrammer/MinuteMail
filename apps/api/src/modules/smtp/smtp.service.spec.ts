import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from '@jest/globals';
import { AddressInfo, createServer } from 'net';
import { SmtpService } from './smtp.service';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const SMTPConnection = require('nodemailer/lib/smtp-connection');

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });

describe('SmtpService', () => {
  let service: SmtpService;
  let port: number;
  let aliases: { id: string; address: string; isActive: boolean; expiresAt: Date }[];
  let saved: string[];
  let expireAfterRcpt: string | null;
  let lockAfterRcpt: string | null;
  let locked: Set<string>;

  const prisma = {
    alias: {
      findUnique: async ({ where }: any) => {
        const found = aliases.find((a) => a.address === where.address);
        if (!found) return null;
        const snapshot = { ...found, user: { isActive: !locked.has(found.address) } };
        if (found.address === lockAfterRcpt) locked.add(found.address);
        if (found.address === expireAfterRcpt) found.expiresAt = new Date(Date.now() - 1000);
        return snapshot;
      },
      findMany: async ({ where }: any) =>
        aliases.filter(
          (a) =>
            where.address.in.includes(a.address) &&
            a.isActive === where.isActive &&
            locked.has(a.address) !== where.user.isActive &&
            a.expiresAt > where.expiresAt.gt,
        ),
    },
    email: {
      create: async ({ data }: any) => {
        saved.push(data.aliasId);
        return data;
      },
      count: async () => 0,
      aggregate: async () => ({ _sum: { sizeBytes: null as number } }),
    },
    $queryRaw: async (): Promise<unknown[]> => [],
    $transaction: async (run: (tx: any) => unknown) => run(prisma),
  };
  const gateway = { server: { to: () => ({ emit: jest.fn() }) } };

  const connect = () =>
    new Promise<any>((resolve, reject) => {
      const connection = new SMTPConnection({ host: '127.0.0.1', port, ignoreTLS: true });
      connection.on('error', reject);
      connection.connect(() => resolve(connection));
    });

  const send = (connection: any, to: string[]) =>
    new Promise<void>((resolve, reject) => {
      connection.send(
        { from: 'sender@example.org', to },
        'Subject: Hello\r\n\r\nBody\r\n',
        (err: Error | null) => (err ? reject(err) : resolve()),
      );
    });

  beforeAll(async () => {
    port = await freePort();
    const config = { get: (key: string) => (key === 'SMTP_PORT' ? port : undefined) };
    service = new SmtpService(config as any, prisma as any, gateway as any);
    service.onModuleInit();
  });

  afterAll(() => service.onModuleDestroy());

  beforeEach(() => {
    const expiresAt = new Date(Date.now() + 60_000);
    aliases = [
      { id: 'a', address: 'a@mail.test', isActive: true, expiresAt },
      { id: 'b', address: 'b@mail.test', isActive: true, expiresAt },
    ];
    saved = [];
    expireAfterRcpt = null;
    lockAfterRcpt = null;
    locked = new Set();
  });

  it('keeps recipients of two emails on one connection apart', async () => {
    const connection = await connect();
    await send(connection, ['a@mail.test']);
    await send(connection, ['b@mail.test']);
    connection.quit();

    expect(saved).toEqual(['a', 'b']);
  });

  it('delivers one email to both of its recipients', async () => {
    const connection = await connect();
    await send(connection, ['a@mail.test', 'b@mail.test']);
    connection.quit();

    expect([...saved].sort()).toEqual(['a', 'b']);
  });

  it('stores one email when a recipient is named twice', async () => {
    const connection = await connect();
    await send(connection, ['a@mail.test', 'a@mail.test']);
    connection.quit();

    expect(saved).toEqual(['a']);
  });

  it('gives nothing to an alias that expires between RCPT and DATA', async () => {
    expireAfterRcpt = 'a@mail.test';
    const connection = await connect();

    await expect(send(connection, ['a@mail.test'])).rejects.toMatchObject({ responseCode: 550 });
    connection.quit();

    expect(saved).toEqual([]);
  });

  it('refuses recipients of a locked account', async () => {
    locked.add('a@mail.test');
    const connection = await connect();

    await expect(send(connection, ['a@mail.test'])).rejects.toThrow();
    connection.quit();

    expect(saved).toEqual([]);
  });

  it('gives nothing to an account that is locked between RCPT and DATA', async () => {
    lockAfterRcpt = 'a@mail.test';
    const connection = await connect();

    await expect(send(connection, ['a@mail.test'])).rejects.toMatchObject({ responseCode: 550 });
    connection.quit();

    expect(saved).toEqual([]);
  });
});
