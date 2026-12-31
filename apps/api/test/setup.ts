import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AddressInfo } from 'net';
import * as nodemailer from 'nodemailer';
import { io, Socket } from 'socket.io-client';
import * as request from 'supertest';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

export const ORIGIN = process.env.CLIENT_URL;
export const PASSWORD = 'password123';

/** Starts the app like main.ts does, on a free HTTP port. */
export async function createApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.listen(0);
  return app;
}

/** An address as the reverse proxy would report it, with rate limits of its own. */
export const randomIp = () =>
  `203.${[0, 0, 0].map(() => Math.floor(Math.random() * 254) + 1).join('.')}`;

export interface TestUser {
  id: string;
  email: string;
  cookie: string;
}

/** Logs in and returns the session cookie. */
export async function login(app: NestExpressApplication, email: string, password = PASSWORD): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/login')
    .set('Origin', ORIGIN)
    .set('X-Forwarded-For', randomIp())
    .send({ email, password })
    .expect(200);
  return res.headers['set-cookie'][0].split(';')[0];
}

/** Registers a new account and logs it in. */
export async function createUser(app: NestExpressApplication): Promise<TestUser> {
  const email = `user_${Date.now()}_${Math.random().toString(16).slice(2)}@example.com`;
  await request(app.getHttpServer())
    .post('/api/auth/register')
    .set('Origin', ORIGIN)
    .set('X-Forwarded-For', randomIp())
    .send({ email, password: PASSWORD })
    .expect(201);
  const cookie = await login(app, email);
  const me = await request(app.getHttpServer()).get('/api/auth/me').set('Cookie', cookie).expect(200);
  return { id: me.body.user.id, email, cookie };
}

type Method = 'get' | 'post' | 'patch' | 'delete';

/** A request like the client sends it: with the origin of the app and the session. */
export const call = (app: NestExpressApplication, method: Method, url: string, user?: TestUser) => {
  const req = request(app.getHttpServer())[method](url).set('Origin', ORIGIN);
  return user ? req.set('Cookie', user.cookie) : req;
};

export function connectSocket(app: NestExpressApplication, cookie?: string, origin = ORIGIN): Socket {
  const { port } = app.getHttpServer().address() as AddressInfo;
  return io(`http://localhost:${port}`, {
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: { ...(cookie && { cookie }), ...(origin && { origin }) },
  });
}

/** Resolves with 'connected' or with the reason why the connection was refused. */
export const outcome = (socket: Socket) =>
  new Promise<string>((resolve) => {
    socket.once('connect', () => resolve('connected'));
    socket.once('connect_error', (error) => resolve(error.message));
  });

export const mailer = () =>
  nodemailer.createTransport({ host: '127.0.0.1', port: Number(process.env.SMTP_PORT), ignoreTLS: true });
