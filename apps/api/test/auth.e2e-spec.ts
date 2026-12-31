import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { createApp } from './setup';

describe('Auth System (E2E)', () => {
  let app: NestExpressApplication;
  const testEmail = `test_${Date.now()}@example.com`;
  const testPassword = 'securePassword123';

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('/auth/register (POST) - should create a user', () => {
    return request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: testEmail, password: testPassword })
      .expect(201)
      .expect((res) => {
        expect(res.body.email).toEqual(testEmail);
        expect(res.body.password).toBeUndefined(); // Should not return password
      });
  });

  it('/auth/register (POST) - should reject invalid input with a list of messages', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'nonsense', password: 'x' })
      .expect(400);

    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('/auth/login (POST) - should return JWT', () => {
    return request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: testEmail, password: testPassword })
      .expect(201)
      .expect((res) => {
        expect(res.body.accessToken).toBeDefined();
      });
  });

  it('/auth/login (POST) - should fail with wrong password', () => {
    return request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: testEmail, password: 'wrong' })
      .expect(401);
  });
});
