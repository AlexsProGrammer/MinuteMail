import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './setup';
import { connectSmtp } from './smtp-client';

const connect = (count: number) => Promise.all(Array.from({ length: count }, connectSmtp));

describe('Limit on the connections of one address (E2E)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('refuses the eleventh, and frees the place when one closes', async () => {
    const connections = await connect(11);
    const open = connections.filter((smtp) => smtp.greeting.startsWith('220'));
    open[0]?.close();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const [again] = await connect(1);
    [...connections, again].forEach((smtp) => smtp.close());

    expect(open).toHaveLength(10);
    expect(connections.map((smtp) => smtp.greeting)).toContain('421 Too many connections from your address');
    expect(again.greeting).toMatch(/^220 /);
  });
});
