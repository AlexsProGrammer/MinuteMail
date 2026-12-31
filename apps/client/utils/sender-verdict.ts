import { AuthResult } from '../types';

export interface Verdict {
  kind: 'confirmed' | 'partly' | 'failed' | 'unknown';
  text: string;
}

const FAILED = ['fail', 'softfail'];

/** The sender check in plain words. It never says "safe": fraudsters own domains too. */
export function senderVerdict(result: AuthResult | null | undefined): Verdict {
  const failed: Verdict = {
    kind: 'failed',
    text: 'The sender could not be confirmed. The address may be forged.',
  };
  if (result) {
    const { spf, dkim, dmarc, domain } = result;
    if (dmarc === 'pass') {
      return { kind: 'confirmed', text: domain ? `Sender confirmed: ${domain}` : 'Sender confirmed' };
    }
    if (dmarc === 'fail') return failed;
    // Without a DMARC rule of the domain, one of the other two still says something.
    if (dmarc === 'none') {
      if (spf === 'pass' || dkim === 'pass') return { kind: 'partly', text: 'Partly confirmed' };
      if (FAILED.includes(spf) || FAILED.includes(dkim)) return failed;
    }
  }
  return { kind: 'unknown', text: 'Not checked' };
}
