import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Subject } from 'rxjs';
import { describeAlias } from '../../common/alias-dto';
import { aliasState, graceMs } from '../../common/alias-state';
import { logFailure } from '../../common/log-failure';
import { PrismaService } from '../../prisma/prisma.service';

export type EmailChange = 'read' | 'unread' | 'deleted' | 'restored';

/** A list entry of a new email. Never the content: the client loads it with a checked request. */
export interface NewEmail {
  id: string;
  aliasId: string;
  sender: string;
  subject: string | null;
  receivedAt: Date;
  sizeBytes: number;
  isRead: boolean;
  attachmentCount: number;
  /** A one-time code of the email. */
  code: string | null;
}

/** What a notification needs to say about a new email. Never the code itself. */
export interface EmailNotice {
  id: string;
  aliasId: string;
  sender: string;
  /** Null if the email holds a code, because subjects often repeat it. */
  subject: string | null;
  hasCode: boolean;
}

export interface LiveEvent {
  room: string;
  event: 'email_received' | 'new_email' | 'emails_changed' | 'alias_changed' | 'alias_removed';
  payload: unknown;
}

/**
 * What the app tells open browser tabs. The gateway sends it on. Call these only
 * after the database is up to date: clients ask for what they are told about.
 */
@Injectable()
export class LiveService {
  private readonly events = new Subject<LiveEvent>();
  readonly events$ = this.events.asObservable();
  /** Per alias, so that an older state never overtakes a newer one. */
  private readonly pending = new Map<string, Promise<void>>();
  private readonly logger = new Logger(LiveService.name);

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  /** The list entry goes to open inboxes, the notice to every tab of the owner. */
  emailReceived(userId: string, email: NewEmail) {
    this.events.next({ room: `alias:${email.aliasId}`, event: 'email_received', payload: email });

    const { id, aliasId, sender, subject, code } = email;
    const notice: EmailNotice = {
      id,
      aliasId,
      sender: code ? sender.split(code).join('') : sender,
      subject: code ? null : subject,
      hasCode: !!code,
    };
    this.events.next({ room: `user:${userId}`, event: 'new_email', payload: notice });
  }

  emailsChanged(userId: string, aliasId: string, ids: string[], change: EmailChange) {
    this.events.next({ room: `user:${userId}`, event: 'emails_changed', payload: { aliasId, ids, change } });
  }

  aliasRemoved(userId: string, id: string) {
    this.events.next({ room: `user:${userId}`, event: 'alias_removed', payload: { id } });
  }

  /**
   * Sends the alias with its current state to its owner. Never throws: what caused
   * it has happened already.
   */
  aliasChanged(aliasId: string): Promise<void> {
    const next = (this.pending.get(aliasId) ?? Promise.resolve()).then(() => this.sendAlias(aliasId));
    this.pending.set(aliasId, next);
    return next.finally(() => {
      if (this.pending.get(aliasId) === next) this.pending.delete(aliasId);
    });
  }

  private async sendAlias(aliasId: string) {
    try {
      const alias = await this.prisma.alias.findUnique({ where: { id: aliasId } });
      if (!alias || aliasState(alias, new Date(), graceMs(this.config)) === 'deleted') return;
      this.events.next({
        room: `user:${alias.userId}`,
        event: 'alias_changed',
        payload: await describeAlias(this.prisma, alias, this.config),
      });
    } catch (error) {
      logFailure(this.logger, 'Could not announce a change of an alias', error);
    }
  }
}
