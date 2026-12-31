import { describe, it, expect } from '@jest/globals';
import { hashRecoveryCode, newRecoveryCode, totpStep } from './codes';
import { decrypt, encrypt } from './secret-box';

// The secret and a code of the test vectors in RFC 6238.
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('two-factor codes', () => {
  it('accepts the current code and its neighbours, and names the time step', () => {
    for (const seconds of [59, 29, 89]) expect(totpStep(SECRET, '287082', seconds * 1000)).toBe(1);
    expect(totpStep(SECRET, '287082', 120_000)).toBeNull();
    expect(totpStep(SECRET, '28708', 59_000)).toBeNull();
  });

  it('makes recovery codes that survive being typed differently', () => {
    const code = newRecoveryCode();
    expect(code).toMatch(/^([2-9a-z]{4}-){3}[2-9a-z]{4}$/);
    expect(hashRecoveryCode(` ${code.toUpperCase().replace(/-/g, ' ')} `)).toBe(hashRecoveryCode(code));
  });

  it('encrypts a secret for one account and one key', () => {
    const key = 'a'.repeat(64);
    const box = encrypt(SECRET, key, 'user-1');
    expect(box).not.toContain(SECRET);
    expect(encrypt(SECRET, key, 'user-1')).not.toBe(box);
    expect(decrypt(box, key, 'user-1')).toBe(SECRET);
    expect(() => decrypt(box, key, 'user-2')).toThrow();
    expect(() => decrypt(box, 'b'.repeat(64), 'user-1')).toThrow();
  });
});
