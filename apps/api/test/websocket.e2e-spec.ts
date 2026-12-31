import { NestExpressApplication } from '@nestjs/platform-express';
import { AddressInfo } from 'net';
import { io, Socket } from 'socket.io-client';
import * as request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { createApp, mailer } from './setup';

describe('WebSocket Gateway (E2E)', () => {
  let app: NestExpressApplication;
  let socket: Socket;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    socket?.close();
    await app.close();
  });

  it('should connect to websocket, join room, and receive email event', async () => {
    const { body: alias } = await request(app.getHttpServer()).post('/api/aliases').expect(201);
    const { port } = app.getHttpServer().address() as AddressInfo;

    socket = io(`http://localhost:${port}`);
    await new Promise<void>((resolve) => socket.on('connect', () => resolve()));
    // The gateway answers with this event once the room is joined.
    const joined = new Promise((resolve) => socket.once('joined_alias', resolve));
    socket.emit('join_alias', { aliasId: alias.id });
    await joined;

    const received = new Promise<any>((resolve) => socket.on('email_received', resolve));
    await mailer().sendMail({
      from: 'sender@example.com',
      to: alias.address,
      subject: 'WS Test Subject',
      text: 'Testing WebSockets',
    });

    const email = await received;
    expect(email.subject).toBe('WS Test Subject');
    expect(email.sender).toContain('sender@example.com');
  });
});
