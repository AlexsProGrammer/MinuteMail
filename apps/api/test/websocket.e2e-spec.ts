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

  /** The answer to "join_alias". */
  const join = (socket: Socket, aliasId: unknown) =>
    socket.timeout(2000).emitWithAck('join_alias', { aliasId });

  /** Collects the events of one kind that a socket gets. */
  const collect = (socket: Socket, event: string) => {
    const events: any[] = [];
    socket.on(event, (payload) => events.push(payload));
    return events;
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

  it('announces a new email to its owner, without the content', async () => {
    const { body: alias } = await call(app, 'post', '/api/aliases', owner).expect(201);

    const socket = await connect(owner);
    expect(await join(socket, alias.id)).toEqual({ ok: true });

    const stranger = await connect(await createUser(app));
    expect(await join(stranger, alias.id)).toEqual({ ok: false });
    expect(await join(stranger, { not: 'a string' })).toEqual({ ok: false });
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
      ['aliasId', 'attachmentCount', 'code', 'id', 'isRead', 'receivedAt', 'sender', 'sizeBytes', 'subject'],
    );
    expect(leaked).toEqual([]);

    // After leaving, nothing arrives any more.
    expect(await socket.timeout(2000).emitWithAck('leave_alias', { aliasId: alias.id })).toEqual({ ok: true });
    let after = 0;
    socket.on('email_received', () => after++);
    await mailer().sendMail({ from: 'sender@example.com', to: alias.address, subject: 'Again', text: 'x' });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(after).toBe(0);
  });

  it('tells the other tabs of the owner about changes, and nobody else', async () => {
    const { body: alias } = await call(app, 'post', '/api/aliases', owner).expect(201);
    const tab = await connect(owner);
    const stranger = await connect(await createUser(app));
    const emails = collect(tab, 'emails_changed');
    const aliases = collect(tab, 'alias_changed');
    const leaked = [collect(stranger, 'emails_changed'), collect(stranger, 'alias_changed')];

    await mailer().sendMail({ from: 'sender@example.com', to: alias.address, subject: 'Tabs', text: 'x' });
    const { body: page } = await call(app, 'get', `/api/aliases/${alias.id}/emails`, owner).expect(200);
    const id = page.items[0].id;

    const opened = await call(app, 'get', `/api/emails/${id}`, owner).expect(200);
    expect(opened.body.isRead).toBe(true);
    expect(opened.body.alias).toBeUndefined();
    await call(app, 'patch', `/api/emails/${id}/read`, owner).send({ isRead: false }).expect(200);
    await call(app, 'delete', `/api/emails/${id}`, owner).expect(200);
    await call(app, 'post', '/api/emails/restore', owner).send({ ids: [id] }).expect(200);
    await call(app, 'patch', `/api/aliases/${alias.id}/pause`, owner).send({ paused: true }).expect(200);
    await settle();

    expect(emails).toEqual(
      ['read', 'unread', 'deleted', 'restored'].map((change) => ({ aliasId: alias.id, ids: [id], change })),
    );
    expect(aliases.map((a) => a.unreadCount)).toEqual([1, 0, 1, 0, 1, 1]);
    expect(aliases[5]).toMatchObject({ id: alias.id, isPaused: true, isFull: false });
    expect(aliases[5].expiresAt).toBe(alias.expiresAt);
    expect(leaked).toEqual([[], []]);
  });
});

describe('Notices of new emails (E2E)', () => {
  let app: NestExpressApplication;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    sockets.forEach((socket) => socket.close());
    await app.close();
  });

  it('reach every tab of the owner and nobody else, without a code', async () => {
    const owner = await createUser(app);
    const { body: alias } = await call(app, 'post', '/api/aliases', owner).expect(201);
    // Neither joins the room of the address.
    const notices: any[][] = [];
    for (const user of [owner, owner, await createUser(app)]) {
      const socket = connectSocket(app, user.cookie);
      sockets.push(socket);
      expect(await outcome(socket)).toBe('connected');
      const received: any[] = [];
      socket.on('new_email', (notice) => received.push(notice));
      notices.push(received);
    }
    const send = (subject: string, text: string) =>
      mailer().sendMail({ from: '"GitHub" <noreply@github.com>', to: alias.address, subject, text });

    await send('Hello', 'No numbers here');
    await send('482913 is your code', 'Your verification code is 482913.');
    await new Promise((resolve) => setTimeout(resolve, 500));

    const [first, second, stranger] = notices;
    expect(stranger).toEqual([]);
    expect(second).toEqual(first);
    expect(first).toEqual([
      { id: expect.any(String), aliasId: alias.id, sender: expect.stringContaining('GitHub'), subject: 'Hello', hasCode: false },
      { id: expect.any(String), aliasId: alias.id, sender: expect.stringContaining('GitHub'), subject: null, hasCode: true },
    ]);
    expect(JSON.stringify(first)).not.toContain('482913');
  });
});
