import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { describe, it, beforeAll, afterAll } from '@jest/globals';
import { createApp } from './setup';

describe('Rate Limiting (E2E)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should allow 5 requests and block the 6th', async () => {
    const agent = request(app.getHttpServer());

    for (let i = 0; i < 5; i++) {
      await agent.post('/api/aliases').expect(201);
    }

    await agent.post('/api/aliases').expect(429);
  });
});
