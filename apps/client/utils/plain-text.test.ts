import { describe, expect, it } from 'vitest';
import { splitAtAddresses } from './plain-text';

const links = (text: string) => splitAtAddresses(text).filter((p) => p.href).map((p) => p.href);

describe('splitAtAddresses', () => {
  it('finds web addresses without the punctuation around them', () => {
    expect(links('Go to https://a.test/x?y=1. (or http://b.test/w_(v)), <https://c.test>!')).toEqual([
      'https://a.test/x?y=1',
      'http://b.test/w_(v)',
      'https://c.test',
    ]);
  });

  it('keeps the whole text', () => {
    const text = 'See (https://a.test).\nBye';
    expect(splitAtAddresses(text).map((p) => p.text).join('')).toBe(text);
  });

  it('ignores other schemes', () => {
    expect(links('javascript:alert(1) ftp://a.test')).toEqual([]);
  });
});
