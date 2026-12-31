import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { PrismaService } from '../../prisma/prisma.service';
import { Alias } from '@prisma/client';
import { EmailsGateway } from '../gateway/emails.gateway';

// Without responseCode the library answers 550 to RCPT and 450 to DATA. The
// message must not contain the code again, the library puts it in front.
function smtpError(responseCode: number, message: string) {
  return Object.assign(new Error(message), { responseCode });
}

@Injectable()
export class SmtpService implements OnModuleInit, OnModuleDestroy {
  private server: SMTPServer;
  private readonly logger = new Logger(SmtpService.name);

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
    private emailsGateway: EmailsGateway,
  ) {}

  onModuleInit() {
    this.server = new SMTPServer({
      authOptional: true,
      banner: '10-Min Mail Service',
      size: 10 * 1024 * 1024, // 10 MB limit
      closeTimeout: 5000, // ms open connections get to finish on shutdown
      disabledCommands: ['AUTH'],

      onConnect: (session, cb) => {
        this.logger.log(`New SMTP connection from ${session.remoteAddress}`);
        cb();
      },

      onRcptTo: async (address, session, cb) => {
        const recipientEmail = address.address;

        try {
          const alias = await this.prisma.alias.findUnique({
            where: { address: recipientEmail },
            include: { user: { select: { isActive: true } } },
          });

          if (!alias || !alias.isActive || !alias.user.isActive) {
            return cb(smtpError(550, 'Invalid recipient'));
          }

          if (alias.expiresAt < new Date()) {
            return cb(smtpError(550, 'Alias expired'));
          }

          cb();
        } catch (error) {
          this.logger.error(`Error validating recipient ${recipientEmail}`, error);
          cb(smtpError(451, 'Temporary server error'));
        }
      },

      onData: async (stream, session, cb) => {
        // The envelope is reset for every message, so recipients of an earlier
        // message on the same connection can never receive this one.
        const addresses = [...new Set(session.envelope.rcptTo.map((r) => r.address))];
        let aliases: Alias[];

        try {
          aliases = await this.prisma.alias.findMany({
            where: {
              address: { in: addresses },
              isActive: true,
              expiresAt: { gt: new Date() },
              user: { isActive: true },
            },
          });
        } catch (error) {
          this.logger.error('Error loading recipients', error);
          stream.resume();
          return cb(smtpError(451, 'Temporary server error'));
        }

        if (aliases.length === 0) {
          stream.resume();
          return cb(smtpError(550, 'No valid recipients'));
        }

        simpleParser(stream, async (err, parsed) => {
          if (err) {
            this.logger.error('Error parsing email', err);
            return cb(smtpError(554, 'The email cannot be read'));
          }

          try {
            // Calculate approximate size
            const bodyText = parsed.text || '';
            const bodyHtml = (parsed.html as string) || '';
            const approxSize = bodyText.length + bodyHtml.length;

            const savePromises = aliases.map(async (alias) => {
              const newEmail = await this.prisma.email.create({
                data: {
                  aliasId: alias.id,
                  sender: parsed.from?.text || 'unknown',
                  subject: parsed.subject || '(No Subject)',
                  bodyText: bodyText,
                  bodyHtml: bodyHtml,
                  sizeBytes: approxSize,
                },
              });

              this.logger.log(`Email saved for alias ${alias.address}`);
              // Never the content: the client loads it with a checked request.
              const { id, aliasId, sender, subject, receivedAt, sizeBytes, isRead } = newEmail;
              this.emailsGateway.server
                .to(`alias:${alias.id}`)
                .emit('email_received', { id, aliasId, sender, subject, receivedAt, sizeBytes, isRead });
            });

            await Promise.all(savePromises);
            cb();
          } catch (dbError) {
            this.logger.error('Error saving email to database', dbError);
            cb(smtpError(451, 'Temporary server error'));
          }
        });
      },
    });

    const port = this.configService.get<number>('SMTP_PORT');
    this.server.listen(port, () => {
      this.logger.log(`SMTP Server listening on port ${port}`);
    });


    this.server.on('error', (err) => {
      this.logger.error('SMTP Server Error', err);
    });
  }

  onModuleDestroy() {
    return new Promise<void>((resolve) => {
      if (!this.server) return resolve();
      this.server.close(() => {
        this.logger.log('SMTP Server closed');
        resolve();
      });
    });
  }
}