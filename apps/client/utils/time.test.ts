import { describe, it, expect } from 'vitest';
import { expiryLevel } from './time';

describe('expiryLevel', () => {
  it('is red below 5 minutes, amber below 15, otherwise neutral', () => {
    const minute = 60_000;
    expect(expiryLevel(5 * minute - 1)).toBe('red');
    expect(expiryLevel(5 * minute)).toBe('amber');
    expect(expiryLevel(15 * minute - 1)).toBe('amber');
    expect(expiryLevel(15 * minute)).toBe('neutral');
    expect(expiryLevel(60 * minute)).toBe('neutral');
  });
});
