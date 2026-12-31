// Must come first: the settings are read while the app is imported.
import './many-per-address';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { NestExpressApplication } from '@nestjs/platform-express';
import { call, createApp } from './setup';
import { connectSmtp } from './smtp-client';

const connect = (count: number) => Promise.all(Array.from({ length: count }, connectSmtp));

describe('Limit on all connections (E2E)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('gives the surplus of 60 simultaneous connections 421, while the API answers', async () => {
    const connections = await connect(60);
    const codes = connections.map((smtp) => smtp.greeting.slice(0, 3));
    await call(app, 'get', '/api/status').expect(200);
    connections.forEach((smtp) => smtp.close());

    expect(codes.filter((code) => code === '220')).toHaveLength(50);
    expect(codes.filter((code) => code === '421')).toHaveLength(10);
  });
});
