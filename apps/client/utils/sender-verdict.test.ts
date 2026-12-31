import { describe, expect, it } from 'vitest';
import { senderVerdict } from './sender-verdict';

const verdict = (spf: string, dkim: string, dmarc: string) => senderVerdict({ spf, dkim, dmarc, domain: 'github.com' });

describe('senderVerdict', () => {
  it('says what the check found, and never "safe"', () => {
    expect(verdict('pass', 'pass', 'pass').text).toBe('Sender confirmed: github.com');
    expect(verdict('pass', 'none', 'none').text).toBe('Partly confirmed');
    expect(verdict('fail', 'pass', 'none').text).toBe('Partly confirmed');
    expect(verdict('pass', 'pass', 'fail').kind).toBe('failed');
    expect(verdict('fail', 'none', 'none').kind).toBe('failed');
    expect(verdict('none', 'none', 'none').text).toBe('Not checked');
    expect(verdict('pass', 'none', 'temperror').text).toBe('Not checked');
    expect(senderVerdict(null).text).toBe('Not checked');
  });
});
