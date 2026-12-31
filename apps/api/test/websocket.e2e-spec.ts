import { NestExpressApplication } from '@nestjs/platform-express';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { Socket } from 'socket.io-client';
import { call, connectSocket, createApp, createUser, mailer, outcome, TestUser } from './setup';

describe('WebSocket Gateway (E2E)', () => {
  let app: NestExpressApplication;
  let owner: TestUser;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    app = await createApp();
    owner = await createUser(app);
  });

  afterAll(async () => {
    sockets.forEach((socket) => socket.close());
    await app.close();
  });

  const connect = async (user: TestUser) => {
    const socket = connectSocket(app, user.cookie);
    sockets.push(socket);
    expect(await outcome(socket)).toBe('connected');
    return socket;
  };

  /** The answer to "join_alias": the event, or the error. */
  const join = (socket: Socket, aliasId: unknown) =>
    new Promise<string>((resolve) => {
      socket.once('joined_alias', () => resolve('joined'));
      socket.once('exception', (error) => resolve(error.message));
      socket.emit('join_alias', { aliasId });
    });

  it('announces a new email to its owner, without the content', async () => {
    const { body: alias } = await call(app, 'post', '/api/aliases', owner).expect(201);

    const socket = await connect(owner);
    expect(await join(socket, alias.id)).toBe('joined');

    const stranger = await connect(await createUser(app));
    expect(await join(stranger, alias.id)).toBe('Alias not found');
    expect(await join(stranger, { not: 'a string' })).toBe('Alias not found');
    const leaked: unknown[] = [];
    stranger.on('email_received', (email) => leaked.push(email));

    const received = new Promise<any>((resolve) => socket.once('email_received', resolve));
    await mailer().sendMail({
      from: 'sender@example.com',
      to: alias.address,
      subject: 'WS Test Subject',
      text: 'Testing WebSockets',
    });

    const email = await received;
    expect(email.subject).toBe('WS Test Subject');
    expect(Object.keys(email).sort()).toEqual(
      ['aliasId', 'id', 'isRead', 'receivedAt', 'sender', 'sizeBytes', 'subject'],
    );
    expect(leaked).toEqual([]);

    // After leaving, nothing arrives any more.
    await new Promise((resolve) => {
      socket.once('left_alias', resolve);
      socket.emit('leave_alias', { aliasId: alias.id });
    });
    let after = 0;
    socket.on('email_received', () => after++);
    await mailer().sendMail({ from: 'sender@example.com', to: alias.address, subject: 'Again', text: 'x' });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(after).toBe(0);
  });
});
