import { describe, it, expect, beforeAll, afterAll, beforeEach, jest } from '@jest/globals';
import { execFileSync } from 'child_process';
import { X509Certificate } from 'crypto';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { AddressInfo, createServer } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import { isOpen, owner } from '../../common/alias-state';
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
  let aliases: { id: string; address: string; expiresAt: Date }[];
  let saved: string[];
  let expireAfterRcpt: string | null;
  let lockAfterRcpt: string | null;
  let locked: Set<string>;

  const prisma = {
    alias: {
      findUnique: async ({ where }: any) => {
        const found = aliases.find((a) => a.address === where.address);
        if (!found) return null;
        const snapshot = { ...found, user: owner(!locked.has(found.address)) };
        if (found.address === lockAfterRcpt) locked.add(found.address);
        if (found.address === expireAfterRcpt) found.expiresAt = new Date(Date.now() - 1000);
        return snapshot;
      },
      findMany: async ({ where }: any) =>
        aliases.filter(
          (a) =>
            where.address.in.includes(a.address) &&
            locked.has(a.address) !== isOpen(where.user) &&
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
  const live = { emailReceived: jest.fn(), aliasChanged: jest.fn() };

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
    service = new SmtpService(config as any, prisma as any, live as any, { check: async () => null } as any);
    service.onModuleInit();
  });

  afterAll(() => service.onModuleDestroy());

  beforeEach(() => {
    const expiresAt = new Date(Date.now() + 60_000);
    aliases = [
      { id: 'a', address: 'a@mail.test', expiresAt },
      { id: 'b', address: 'b@mail.test', expiresAt },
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

describe('SmtpService certificate', () => {
  const dir = mkdtempSync(join(tmpdir(), 'smtp-tls-'));
  const cert = join(dir, 'cert.pem');
  const key = join(dir, 'key.pem');
  const issue = (name: string) =>
    execFileSync(
      'openssl',
      ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', `/CN=${name}`, '-keyout', key, '-out', cert],
      { stdio: 'ignore' },
    );
  let service: SmtpService;
  let port: number;

  /** The certificate a sender sees after STARTTLS. */
  const presented = () =>
    new Promise<string>((resolve, reject) => {
      const connection = new SMTPConnection({
        host: '127.0.0.1',
        port,
        requireTLS: true,
        tls: { rejectUnauthorized: false },
      });
      connection.on('error', reject);
      connection.connect(() => {
        const peer = connection._socket.getPeerCertificate();
        resolve(new X509Certificate(peer.raw).subject);
        connection.quit();
      });
    });

  beforeAll(async () => {
    issue('first.test');
    port = await freePort();
    const env: Record<string, unknown> = { SMTP_PORT: port, MAIL_TLS_CERT: cert, MAIL_TLS_KEY: key };
    service = new SmtpService({ get: (name: string) => env[name] } as any, {} as any, {} as any, {} as any);
    service.certificateCheckMs = 100;
    service.onModuleInit();
  });

  afterAll(async () => {
    await service.onModuleDestroy();
    rmSync(dir, { recursive: true });
  });

  it('offers the configured one, and a renewed one without a restart', async () => {
    expect(await presented()).toBe('CN=first.test');
    const before = readFileSync(cert, 'utf8');

    issue('second.test');
    expect(readFileSync(cert, 'utf8')).not.toBe(before);
    await new Promise((resolve) => setTimeout(resolve, 500));

    expect(await presented()).toBe('CN=second.test');
  });
});
