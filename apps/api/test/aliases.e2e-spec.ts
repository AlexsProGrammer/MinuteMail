import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { createApp, createUser } from './setup';

const minutesUntil = (date: string) => (new Date(date).getTime() - Date.now()) / 1000 / 60;

describe('Aliases System (E2E)', () => {
  let app: NestExpressApplication;
  let authToken: string;

  beforeAll(async () => {
    app = await createApp();
    authToken = await createUser(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('/aliases (POST) - Guest should create an alias for one hour', async () => {
    const res = await request(app.getHttpServer()).post('/api/aliases').expect(201);

    expect(res.body.address).toMatch(/@test\.local$/);
    expect(res.body.userId).toBeNull();
    expect(minutesUntil(res.body.expiresAt)).toBeGreaterThan(59);
    expect(minutesUntil(res.body.expiresAt)).toBeLessThan(61);
  });

  it('/aliases (POST) - User should create an alias for one hour', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/aliases')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201);

    expect(res.body.userId).toBeDefined();
    expect(minutesUntil(res.body.expiresAt)).toBeGreaterThan(59);
    expect(minutesUntil(res.body.expiresAt)).toBeLessThan(61);
  });

  it('/aliases (GET) - Guest should not access list', () => {
    return request(app.getHttpServer()).get('/api/aliases').expect(401);
  });

  it('/aliases (GET) - User should see their aliases', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/aliases')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].address).toBeDefined();
  });
});
