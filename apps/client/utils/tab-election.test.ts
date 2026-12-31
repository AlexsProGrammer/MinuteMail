import { describe, it, expect, afterEach } from 'vitest';
import { createElection } from './tab-election';

describe('createElection', () => {
  const tabs: ReturnType<typeof createElection>[] = [];
  const open = (...ids: string[]) => ids.map((id) => tabs[tabs.push(createElection(id)) - 1]);
  afterEach(() => tabs.splice(0).forEach((tab) => tab.close()));

  it('lets exactly one of several hidden tabs act', async () => {
    const [a, b, c] = open('a', 'b', 'c');
    expect(await Promise.all([c.claim('1', false), a.claim('1', false), b.claim('1', false)])).toEqual([
      false,
      true,
      false,
    ]);
  });

  it('prefers a visible tab', async () => {
    const [a, b] = open('a', 'b');
    expect(await Promise.all([a.claim('1', false), b.claim('1', true)])).toEqual([false, true]);
  });

  it('decides for every email anew', async () => {
    const [a, b] = open('a', 'b');
    await Promise.all([a.claim('1', true), b.claim('1', false)]);
    expect(await b.claim('2', false)).toBe(true);
  });
});
