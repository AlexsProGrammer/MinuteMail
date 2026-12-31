import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { promises as dns } from 'dns';
import { authenticate } from 'mailauth';
import { logFailure } from '../../common/log-failure';

/** What SPF, DKIM and DMARC say, as their result words: "pass", "fail", "none", … */
export interface AuthResult {
  spf: string;
  dkim: string;
  dmarc: string;
  /** The domain of the From address that DMARC was checked for. */
  domain?: string;
}

export interface Delivery {
  ip: string;
  helo: string;
  /** From MAIL FROM; empty for bounces. */
  sender: string;
}

const UNKNOWN: AuthResult = { spf: 'unknown', dkim: 'unknown', dmarc: 'unknown' };

/** Checks who sent an email. It never rejects one: many forwarded emails fail. */
@Injectable()
export class SenderCheck {
  private readonly logger = new Logger(SenderCheck.name);
  /** Replaced in tests. */
  resolver: (name: string, type: string) => Promise<unknown> = (name, type) => dns.resolve(name, type);
  timeoutMs = 5000;

  constructor(private config: ConfigService) {}

  /** Null if switched off. Takes at most "timeoutMs". */
  async check(raw: Buffer, { ip, helo, sender }: Delivery): Promise<AuthResult | null> {
    if (String(this.config.get('SENDER_CHECK') ?? true) === 'false') return null;

    let timer: NodeJS.Timeout;
    const timeout = new Promise<AuthResult>((resolve) => {
      timer = setTimeout(() => resolve(UNKNOWN), this.timeoutMs);
    });
    const checked = authenticate(raw, {
      ip,
      helo,
      sender,
      mta: this.config.get<string>('DOMAIN'),
      resolver: this.resolver as never,
      disableArc: true,
      disableBimi: true,
    }).then(
      ({ spf, dkim, dmarc }): AuthResult => {
        const signatures = (dkim?.results ?? []).map((result) => result.status.result as string);
        return {
          spf: (spf && spf.status.result) || 'none',
          dkim: signatures.includes('pass') ? 'pass' : (signatures[0] ?? 'none'),
          dmarc: (dmarc && dmarc.status.result) || 'none',
          ...(dmarc && dmarc.status.header?.from && { domain: String(dmarc.status.header.from) }),
        };
      },
      (error) => {
        logFailure(this.logger, 'Could not check the sender of an email', error);
        return UNKNOWN;
      },
    );

    try {
      return await Promise.race([checked, timeout]);
    } finally {
      clearTimeout(timer!);
    }
  }
}
