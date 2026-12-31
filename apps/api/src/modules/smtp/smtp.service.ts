import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { readFileSync, unwatchFile, watchFile } from 'fs';
import { Readable } from 'stream';
import { ConfigService } from '@nestjs/config';
import { SMTPServer } from 'smtp-server';
import { ParsedEmail, parseEmail } from '../emails/attachments';
import { normalizeAddress } from '../../common/address';
import { logFailure } from '../../common/log-failure';
import { isMailboxFull } from '../../common/mailbox';
import { aliasState, graceMs, isOpen, owner, receivesMail } from '../../common/alias-state';
import { AuthResult, SenderCheck } from './sender-check';
import { detectCode } from './detect-code';
import { MAIL_DEFAULTS } from '../../config/env.schema';
import { PrismaService } from '../../prisma/prisma.service';
import { Alias } from '@prisma/client';
import { LiveService } from '../live/live.service';

// Without responseCode the library answers 550 to RCPT and 450 to DATA. The
// message must not contain the code again, the library puts it in front.
function smtpError(responseCode: number, message: string) {
  return Object.assign(new Error(message), { responseCode });
}

/**
 * Collects the email in memory. Resolves with null if it is larger than the limit:
 * what was collected is thrown away and the rest is only drained. A sender that goes
 * on to twice the limit is reported once, so that it can be cut off.
 */
function readLimited(stream: Readable, maxBytes: number, onFlood: () => void) {
  return new Promise<Buffer | null>((resolve, reject) => {
    let chunks: Buffer[] = [];
    let size = 0;
    let flooded = false;
    stream.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= maxBytes) return void chunks.push(chunk);
      chunks = [];
      if (!flooded && size > 2 * maxBytes) {
        flooded = true;
        onFlood();
      }
    });
    stream.on('end', () => resolve(size > maxBytes ? null : Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

// Postgres rejects NUL characters in text, and the sender would retry for days.
const withoutNul = (text: string) => text.replace(/\0/g, '');

@Injectable()
export class SmtpService implements OnModuleInit, OnModuleDestroy {
  private server: SMTPServer;
  /** Open connections per address, and which sessions are counted in it. */
  private readonly openByAddress = new Map<string, number>();
  private readonly counted = new Set<string>();
  private watchedFiles: string[] = [];
  /** How often the certificate files are checked for changes, in ms. */
  certificateCheckMs = 60_000;
  private readonly logger = new Logger(SmtpService.name);

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
    private live: LiveService,
    private senderCheck: SenderCheck,
  ) {}

  /** A numeric setting of the mail server. */
  private limit(key: keyof typeof MAIL_DEFAULTS): number {
    return Number(this.configService.get(key) ?? MAIL_DEFAULTS[key]);
  }

  /** Answers and closes a connection whose data we no longer want to read. */
  private disconnect(sessionId: string, code: number, message: string) {
    // The library hands out sessions, not connections.
    const connections = (this.server as unknown as { connections: Set<any> }).connections;
    for (const connection of connections) {
      if (connection.id !== sessionId) continue;
      connection.send(code, message);
      connection.close();
    }
  }

  /** Stores the email for one alias and announces it. False if the mailbox is full. */
  private async store(
    alias: Alias,
    { parsed, attachments }: ParsedEmail,
    code: string | null,
    authResult: AuthResult | null,
    raw: Buffer,
  ): Promise<boolean> {
    const newEmail = await this.prisma.$transaction(async (tx) => {
      // Deliveries to the same alias wait here, so that none of them slips past the limit.
      await tx.$queryRaw`SELECT 1 FROM "Alias" WHERE id = ${alias.id} FOR UPDATE`;
      if (await isMailboxFull(tx, alias.id, this.configService)) return null;

      return tx.email.create({
        data: {
          aliasId: alias.id,
          sender: withoutNul(parsed.from?.text || 'unknown'),
          subject: withoutNul(parsed.subject || '(No Subject)'),
          bodyText: withoutNul(parsed.text || ''),
          bodyHtml: withoutNul(parsed.html || ''),
          sizeBytes: raw.length,
          code,
          ...(authResult && { authResult: { ...authResult } }),
          source: { create: { raw } },
          attachments: { create: attachments },
        },
      });
    });
    if (!newEmail) return false;

    this.logger.log(`Email of ${raw.length} bytes saved for alias ${alias.id.slice(0, 8)}`);
    this.logger.debug(`Saved for ${alias.address}, from ${newEmail.sender}`);
    const { id, aliasId, sender, subject, receivedAt, sizeBytes, isRead } = newEmail;
    const attachmentCount = attachments.filter((attachment) => !attachment.isInline).length;
    this.live.emailReceived(alias.userId, { id, aliasId, sender, subject, receivedAt, sizeBytes, isRead, attachmentCount, code });
    await this.live.aliasChanged(aliasId);
    return true;
  }

  /** The configured certificate, or nothing: the library then uses a self-signed one. */
  private certificate(): { cert: Buffer; key: Buffer } | undefined {
    const cert = this.configService.get<string>('MAIL_TLS_CERT');
    const key = this.configService.get<string>('MAIL_TLS_KEY');
    return cert && key ? { cert: readFileSync(cert), key: readFileSync(key) } : undefined;
  }

  /** Takes over a renewed certificate without a restart. */
  private watchCertificate() {
    if (!this.certificate()) return;
    this.watchedFiles = ['MAIL_TLS_CERT', 'MAIL_TLS_KEY'].map((key) => this.configService.get<string>(key));

    for (const file of this.watchedFiles) {
      // Polling, because renewals often replace a link rather than the file.
      watchFile(file, { interval: this.certificateCheckMs, persistent: false }, () => {
        try {
          this.server.updateSecureContext(this.certificate());
          this.logger.log('Loaded the new TLS certificate');
        } catch (error) {
          // Also while only one of the two files is renewed yet.
          logFailure(this.logger, 'Could not load the TLS certificate, keeping the old one', error);
        }
      });
    }
  }

  onModuleInit() {
    const maxBytes = this.limit('MAIL_MAX_BYTES');
    const maxPerAddress = this.limit('MAIL_MAX_CLIENTS_PER_IP');
    const maxRecipients = this.limit('MAIL_MAX_RECIPIENTS');

    this.server = new SMTPServer({
      ...this.certificate(),
      authOptional: true,
      banner: 'MinuteMail',
      // Senders that announce a larger size are refused before they send it.
      size: maxBytes,
      maxClients: this.limit('MAIL_MAX_CLIENTS'), // the surplus gets 421
      socketTimeout: 60_000, // ms a silent connection is kept
      closeTimeout: 5000, // ms open connections get to finish on shutdown
      disabledCommands: ['AUTH'],

      onConnect: (session, cb) => {
        const open = this.openByAddress.get(session.remoteAddress) ?? 0;
        if (open >= maxPerAddress) {
          return cb(smtpError(421, 'Too many connections from your address'));
        }
        this.openByAddress.set(session.remoteAddress, open + 1);
        this.counted.add(session.id);
        this.logger.log(`New SMTP connection, ${this.counted.size} open`);
        this.logger.debug(`Connection from ${session.remoteAddress}`);
        cb();
      },

      // Also called for connections that were refused and never counted.
      onClose: (session) => {
        if (!this.counted.delete(session.id)) return;
        const open = this.openByAddress.get(session.remoteAddress) - 1;
        if (open > 0) this.openByAddress.set(session.remoteAddress, open);
        else this.openByAddress.delete(session.remoteAddress);
      },

      onRcptTo: async (address, session, cb) => {
        const recipientEmail = normalizeAddress(address.address);

        if (session.envelope.rcptTo.length >= maxRecipients) {
          return cb(smtpError(452, 'Too many recipients'));
        }

        try {
          const alias = await this.prisma.alias.findUnique({
            where: { address: recipientEmail },
            include: { user: { select: owner(true) } },
          });

          const state = alias && aliasState(alias, new Date(), graceMs(this.configService));
          if (!alias || state === 'deleted' || !isOpen(alias.user)) {
            return cb(smtpError(550, 'Invalid recipient'));
          }
          if (state === 'expired') return cb(smtpError(550, 'Alias expired'));

          cb();
        } catch (error) {
          logFailure(this.logger, 'Error validating a recipient', error);
          this.logger.debug(`Recipient was ${recipientEmail}`);
          cb(smtpError(451, 'Temporary server error'));
        }
      },

      onData: async (stream, session, cb) => {
        const tooLarge = smtpError(552, 'The email is too large');
        let raw: Buffer | null;

        try {
          raw = await readLimited(stream, maxBytes, () =>
            this.disconnect(session.id, tooLarge.responseCode, tooLarge.message),
          );
        } catch {
          return; // The connection is gone, nobody is left to answer.
        }
        if (!raw) return cb(tooLarge);

        // The envelope is reset for every message, so recipients of an earlier
        // message on the same connection can never receive this one.
        const addresses = [...new Set(session.envelope.rcptTo.map((r) => normalizeAddress(r.address)))];
        let aliases: Alias[];

        try {
          aliases = await this.prisma.alias.findMany({
            where: {
              address: { in: addresses },
              ...receivesMail(new Date()),
              user: owner(true),
            },
          });
        } catch (error) {
          logFailure(this.logger, 'Error loading recipients', error);
          return cb(smtpError(451, 'Temporary server error'));
        }

        if (aliases.length === 0) return cb(smtpError(550, 'No valid recipients'));

        // Paused aliases accept the email and discard it, the sender does not notice.
        const receiving = aliases.filter((alias) => !alias.isPaused);
        if (receiving.length === 0) return cb();

        let email: ParsedEmail;
        try {
          email = await parseEmail(raw);
        } catch (error) {
          logFailure(this.logger, 'Error parsing email', error);
          return cb(smtpError(554, 'The email cannot be read'));
        }

        const code = detectCode({ subject: email.parsed.subject, text: email.parsed.text });
        const authResult = await this.senderCheck.check(raw, {
          ip: session.remoteAddress,
          helo: session.hostNameAppearsAs || '',
          sender: (session.envelope.mailFrom && session.envelope.mailFrom.address) || '',
        });

        try {
          let stored = 0;
          let full = 0;
          // One after the other, so that many recipients do not use up the database connections.
          for (const alias of receiving) {
            if (await this.store(alias, email, code, authResult, raw)) stored++;
            else full++;
          }

          // A full mailbox must not keep the email from the others.
          // With a paused recipient the answer stays 250, a refusal would give the pause away.
          if (stored === 0 && full > 0 && receiving.length === aliases.length) {
            return cb(smtpError(552, 'Mailbox full'));
          }
          cb();
        } catch (dbError) {
          logFailure(this.logger, 'Error saving email to database', dbError);
          cb(smtpError(451, 'Temporary server error'));
        }
      },
    });

    this.watchCertificate();

    const port = this.configService.get<number>('SMTP_PORT');
    this.server.listen(port, () => {
      this.logger.log(`SMTP Server listening on port ${port}`);
    });


    this.server.on('error', (err) => {
      this.logger.error('SMTP Server Error', err);
    });
  }

  onModuleDestroy() {
    this.watchedFiles.forEach((file) => unwatchFile(file));
    return new Promise<void>((resolve) => {
      if (!this.server) return resolve();
      this.server.close(() => {
        this.logger.log('SMTP Server closed');
        resolve();
      });
    });
  }
}