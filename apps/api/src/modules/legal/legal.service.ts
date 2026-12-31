import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { resolve } from 'path';
import { graceMs } from '../../common/alias-state';
import { UNDO_MS } from '../../common/emails';
import { INVITE_KEEP_DAYS, TOKEN_KEEP_DAYS } from '../cleanup/cleanup.queries';
import { IDLE_LIMIT_MS, SESSION_LIFETIME_MS } from '../sessions/sessions.service';

export const LEGAL_PAGES = ['privacy', 'imprint'] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

const DAY = 24 * 60 * 60 * 1000;

/** The operator's legal texts, read from Markdown files. */
@Injectable()
export class LegalService implements OnModuleInit {
  private readonly logger = new Logger(LegalService.name);

  constructor(private config: ConfigService) {}

  // The default is "legal" in the repository root, also inside the container.
  private path(page: LegalPage) {
    return resolve(this.config.get<string>('LEGAL_DIR') || '../../legal', `${page}.md`);
  }

  onModuleInit() {
    for (const page of LEGAL_PAGES) {
      if (!existsSync(this.path(page))) {
        this.logger.warn(`${page}.md is missing, so the app links no ${page} page. See legal/README.md.`);
      }
    }
  }

  available(): Record<LegalPage, boolean> {
    return { privacy: existsSync(this.path('privacy')), imprint: existsSync(this.path('imprint')) };
  }

  async read(page: string): Promise<string> {
    if (!LEGAL_PAGES.includes(page as LegalPage)) throw new NotFoundException({ code: 'page_not_found' });
    let text: string;
    try {
      text = await readFile(this.path(page as LegalPage), 'utf8');
    } catch {
      throw new NotFoundException({ code: 'page_not_found' });
    }
    const values = this.values();
    // {{name}} stands for a period of this installation.
    return text.replace(/\{\{(\w+)\}\}/g, (match, name) => values[name] ?? match);
  }

  private values(): Record<string, string> {
    const hours = graceMs(this.config) / 3_600_000;
    return {
      mailDomain: this.config.get<string>('DOMAIN'),
      aliasRetention: this.config.get<boolean>('CLEANUP_ENABLED')
        ? `${hours} hours after the address expired`
        : 'until the operator removes them; they are inaccessible ' + `${hours} hours after the address expired`,
      aliasGraceHours: String(hours),
      undoMinutes: String(UNDO_MS / 60_000),
      sessionDays: String(SESSION_LIFETIME_MS / DAY),
      sessionIdleDays: String(IDLE_LIMIT_MS / DAY),
      tokenDays: String(TOKEN_KEEP_DAYS),
      inviteDays: String(INVITE_KEEP_DAYS),
    };
  }
}
