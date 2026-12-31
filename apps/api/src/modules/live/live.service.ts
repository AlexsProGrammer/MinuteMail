import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Subject } from 'rxjs';
import { aliasState, graceMs } from '../../common/alias-state';
import { LIVE_EMAIL } from '../../common/emails';
import { logFailure } from '../../common/log-failure';
import { isMailboxFull } from '../../common/mailbox';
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
}

export interface LiveEvent {
  room: string;
  event: 'email_received' | 'emails_changed' | 'alias_changed' | 'alias_removed';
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

  emailReceived(email: NewEmail) {
    this.events.next({ room: `alias:${email.aliasId}`, event: 'email_received', payload: email });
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
      const [unreadCount, emailCount, isFull] = await Promise.all([
        this.prisma.email.count({ where: { aliasId, isRead: false, ...LIVE_EMAIL } }),
        this.prisma.email.count({ where: { aliasId, ...LIVE_EMAIL } }),
        isMailboxFull(this.prisma, aliasId, this.config),
      ]);
      this.events.next({
        room: `user:${alias.userId}`,
        event: 'alias_changed',
        payload: { ...alias, unreadCount, emailCount, isFull },
      });
    } catch (error) {
      logFailure(this.logger, 'Could not announce a change of an alias', error);
    }
  }
}
