import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { PrismaService } from './../src/prisma/prisma.service';
import { createApp, mailer } from './setup';

describe('SMTP Server (E2E)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should receive and store email for active alias', async () => {
    const { body: alias } = await request(app.getHttpServer()).post('/api/aliases').expect(201);

    // The server answers only after the email is saved.
    const sent = await mailer().sendMail({
      from: 'sender@example.com',
      to: alias.address,
      subject: 'E2E Test Subject',
      text: 'This is a test email body.',
      html: '<p>This is a test email body.</p>',
    });
    expect(sent.accepted).toContain(alias.address);

    const stored = await prisma.email.findMany({ where: { aliasId: alias.id } });
    expect(stored).toHaveLength(1);
    expect(stored[0].sender).toContain('sender@example.com');
    expect(stored[0].subject).toBe('E2E Test Subject');
    expect(stored[0].bodyText).toContain('This is a test email body.');
    expect(stored[0].bodyHtml).toContain('<p>This is a test email body.</p>');
  });

  it('should reject email for invalid alias', async () => {
    await expect(
      mailer().sendMail({
        from: 'sender@example.com',
        to: 'invalid_user_12345@test.local',
        subject: 'Should Fail',
        text: 'Body',
      }),
    ).rejects.toMatchObject({ response: expect.stringContaining('550 Invalid recipient') });
  });
});
