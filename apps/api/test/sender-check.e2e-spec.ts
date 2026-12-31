import { generateKeyPairSync } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from './../src/prisma/prisma.service';
import { SenderCheck } from './../src/modules/smtp/sender-check';
import { call, createApp, createUser, mailer, TestUser } from './setup';

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'der' },
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
});

// Fixed DNS answers: the mail of these tests comes from 127.0.0.1.
const TXT: Record<string, string> = {
  // Only its own server may send for this domain.
  'bank.example': 'v=spf1 ip4:192.0.2.1 -all',
  '_dmarc.bank.example': 'v=DMARC1; p=reject',
  'shop.example': 'v=spf1 ip4:127.0.0.1 -all',
  '_dmarc.shop.example': 'v=DMARC1; p=reject',
  'signed.example': 'v=spf1 -all',
  '_dmarc.signed.example': 'v=DMARC1; p=reject',
  'test._domainkey.signed.example': `v=DKIM1; k=rsa; p=${publicKey.toString('base64')}`,
  'small.example': 'v=spf1 ip4:127.0.0.1 -all',
};

const resolver = async (name: string, type: string) => {
  if (type === 'TXT' && TXT[name]) return [[TXT[name]]];
  throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
};

describe('Sender check (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let user: TestUser;
  let alias: { id: string; address: string };
  let check: SenderCheck;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    check = app.get(SenderCheck);
    app.get(ConfigService).set('SENDER_CHECK', true);
    check.resolver = resolver;
    user = await createUser(app);
    alias = (await call(app, 'post', '/api/aliases', user).expect(201)).body;
  });

  afterAll(async () => {
    await app.close();
  });

  async function receive(subject: string, from: string, options: object = {}) {
    await mailer().sendMail({ from, to: alias.address, subject, text: 'Hello', ...options });
    const { id } = await prisma.email.findFirstOrThrow({ where: { aliasId: alias.id, subject } });
    return (await call(app, 'get', `/api/emails/${id}`, user).expect(200)).body.authResult;
  }

  it('confirms a sender that passes SPF and DMARC', async () => {
    expect(await receive('Honest', 'news@shop.example')).toEqual({
      spf: 'pass',
      dkim: 'none',
      dmarc: 'pass',
      domain: 'shop.example',
    });
  });

  it('confirms a sender with a valid signature', async () => {
    const result = await receive('Signed', 'a@signed.example', {
      dkim: { domainName: 'signed.example', keySelector: 'test', privateKey },
    });
    expect(result).toMatchObject({ dkim: 'pass', dmarc: 'pass', domain: 'signed.example' });
  });

  it('reports a forged sender as not confirmed, and accepts the email', async () => {
    expect(await receive('Forged', 'security@bank.example')).toMatchObject({ spf: 'fail', dmarc: 'fail' });
  });

  it('keeps apart a domain without DMARC and one without any record', async () => {
    expect(await receive('Partly', 'a@small.example')).toMatchObject({ spf: 'pass', dmarc: 'none' });
    expect(await receive('Nothing', 'a@nothing.example')).toMatchObject({ spf: 'none', dkim: 'none', dmarc: 'none' });
  });

  it('does not wait longer than 5 seconds for a slow DNS server', async () => {
    check.resolver = () => new Promise(() => {});
    const started = Date.now();
    const result = await receive('Slow', 'a@slow.example');
    const took = Date.now() - started;
    check.resolver = resolver;

    expect(result).toEqual({ spf: 'unknown', dkim: 'unknown', dmarc: 'unknown' });
    expect(took).toBeGreaterThanOrEqual(4900);
    expect(took).toBeLessThan(7000);
  });
});
