import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as nodemailer from 'nodemailer';
import * as request from 'supertest';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

/** Starts the app like main.ts does, on a free HTTP port. */
export async function createApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.listen(0);
  return app;
}

/** Registers a new account and returns its token. */
export async function createUser(app: NestExpressApplication): Promise<string> {
  const user = { email: `user_${Date.now()}_${Math.random().toString(16).slice(2)}@example.com`, password: 'password123' };
  await request(app.getHttpServer()).post('/api/auth/register').send(user).expect(201);
  const res = await request(app.getHttpServer()).post('/api/auth/login').send(user).expect(201);
  return res.body.accessToken;
}

export const mailer = () =>
  nodemailer.createTransport({ host: '127.0.0.1', port: Number(process.env.SMTP_PORT), ignoreTLS: true });
