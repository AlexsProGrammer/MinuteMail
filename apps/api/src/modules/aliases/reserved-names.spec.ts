import { describe, it, expect } from '@jest/globals';
import { isReservedName } from './reserved-names';

describe('isReservedName', () => {
  it.each(['admin', 'Admin', 'POSTMASTER', 'mailer-daemon', 'no-reply'])('reserves %s', (name) => {
    expect(isReservedName(name)).toBe(true);
  });

  it.each(['alice', 'admin2', 'my-admin'])('allows %s', (name) => {
    expect(isReservedName(name)).toBe(false);
  });
});
