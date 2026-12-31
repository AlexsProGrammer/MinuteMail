import { describe, it, expect } from 'vitest';
import { addressInName, parseSender } from './sender';

describe('parseSender', () => {
  it.each([
    ['"Shop Support" <support@shop.test>', 'Shop Support', 'support@shop.test'],
    ['Shop <support@shop.test>', 'Shop', 'support@shop.test'],
    ['"A \\"B\\" C" <a@b.test>', 'A "B" C', 'a@b.test'],
    ['<a@b.test>', '', 'a@b.test'],
    ['a@b.test', '', 'a@b.test'],
    ['unknown', 'unknown', ''],
  ])('splits %s', (sender, name, address) => {
    expect(parseSender(sender)).toEqual({ name, address });
  });
});

describe('addressInName', () => {
  it('finds an address that differs from the real one', () => {
    expect(addressInName(parseSender('"service@bank.test" <x@evil.test>'))).toBe('service@bank.test');
    expect(addressInName(parseSender('"Bank (service@bank.test)" <x@evil.test>'))).toBe('service@bank.test');
  });

  it('accepts the own address and names without one', () => {
    expect(addressInName(parseSender('"A@b.test" <a@B.test>'))).toBeUndefined();
    expect(addressInName(parseSender('"Meet @ noon." <a@b.test>'))).toBeUndefined();
  });
});
