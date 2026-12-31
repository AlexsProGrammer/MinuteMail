import { AuthResult } from '../types';
import i18n from '../i18n';

export interface Verdict {
  kind: 'confirmed' | 'partly' | 'failed' | 'unknown';
  text: string;
}

const FAILED = ['fail', 'softfail'];

/** The sender check in plain words. It never says "safe": fraudsters own domains too. */
export function senderVerdict(result: AuthResult | null | undefined): Verdict {
  const failed: Verdict = {
    kind: 'failed',
    text: i18n.t('verdict.failed'),
  };
  if (result) {
    const { spf, dkim, dmarc, domain } = result;
    if (dmarc === 'pass') {
      return { kind: 'confirmed', text: domain ? i18n.t('verdict.confirmedDomain', { domain }) : i18n.t('verdict.confirmed') };
    }
    if (dmarc === 'fail') return failed;
    // Without a DMARC rule of the domain, one of the other two still says something.
    if (dmarc === 'none') {
      if (spf === 'pass' || dkim === 'pass') return { kind: 'partly', text: i18n.t('verdict.partly') };
      if (FAILED.includes(spf) || FAILED.includes(dkim)) return failed;
    }
  }
  return { kind: 'unknown', text: i18n.t('verdict.unknown') };
}
