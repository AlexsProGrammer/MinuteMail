import { describe, it, expect } from '@jest/globals';
import { ADJECTIVES, ANIMALS, randomName, THINGS } from './random-name';

describe('randomName', () => {
  it('has at least 40 bits of randomness', () => {
    const lists = [ADJECTIVES, THINGS, ANIMALS];
    for (const list of lists) {
      expect(new Set(list).size).toBe(list.length);
      for (const word of list) expect(word).toMatch(/^[a-z]+$/);
    }
    const names = lists.reduce((product, list) => product * list.length, 1) * 1_000_000;
    expect(Math.log2(names)).toBeGreaterThanOrEqual(40);
  });

  it('makes words and six digits', () => {
    expect(randomName()).toMatch(/^[a-z]+-[a-z]+-[a-z]+-\d{6}$/);
  });
});
