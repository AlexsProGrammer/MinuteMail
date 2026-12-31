import { describe, it, expect } from '@jest/globals';
import { ReadLimiter } from './read-limiter';

const settled = () => new Promise((resolve) => setImmediate(resolve));

describe('ReadLimiter', () => {
  it('lets the third read of a user wait, and other users pass', async () => {
    const limiter = new ReadLimiter();
    const first = await limiter.acquire('a');
    await limiter.acquire('a');
    let third = false;
    void limiter.acquire('a').then(() => (third = true));
    await limiter.acquire('b');
    await settled();
    expect(third).toBe(false);

    first();
    first(); // giving back twice frees one place only
    await settled();
    expect(third).toBe(true);
  });

  it('refuses when very many wait', async () => {
    const limiter = new ReadLimiter();
    for (let i = 0; i < 22; i++) void limiter.acquire('a');
    await expect(limiter.acquire('a')).rejects.toMatchObject({ status: 429 });
  });
});
