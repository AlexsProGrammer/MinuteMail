import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Language } from '../../common/language';
import { logFailure } from '../../common/log-failure';
import { MAIL_TEXTS, renderMail, MailKind } from './mail-texts';

@Injectable()
export class EmailSenderService implements OnModuleInit {
  private readonly logger = new Logger(EmailSenderService.name);
  private transporter: nodemailer.Transporter;

  constructor(private configService: ConfigService) {
    const port = Number(this.configService.get('SMTP_MAIL_PORT') || 587);
    this.transporter = nodemailer.createTransport({
      host: this.configService.get<string>('SMTP_HOST'),
      port,
      secure: port === 465, // TLS from the start; other ports upgrade with STARTTLS
      // Some relays accept mail without a login.
      auth: this.configService.get<string>('SMTP_USER')
        ? {
            user: this.configService.get<string>('SMTP_USER'),
            pass: this.configService.get<string>('SMTP_PASS'),
          }
        : undefined,
    });
  }

  onModuleInit() {
    this.logger.log(this.enabled ? 'Outgoing mail is configured' : 'Outgoing mail is not configured');
  }

  /** Whether outgoing mail is configured. */
  get enabled(): boolean {
    return !!this.configService.get<string>('SMTP_HOST');
  }

  assertEnabled() {
    if (!this.enabled) throw new BadRequestException({ code: 'mail_disabled' });
  }

  async sendEmailChangeEmail(to: string, token: string, language: Language): Promise<void> {
    await this.send('emailChange', to, language, this.link(`verify-email?token=${token}`));
  }

  async sendEmailChangedNotice(to: string, newEmail: string, language: Language): Promise<void> {
    await this.send('emailChanged', to, language, newEmail);
  }

  async sendAlreadyRegisteredNotice(to: string, language: Language): Promise<void> {
    await this.send('alreadyRegistered', to, language, this.link('login'), this.link('forgot-password'));
  }

  async sendVerificationEmail(to: string, token: string, language: Language): Promise<void> {
    await this.send('verification', to, language, this.link(`verify-email?token=${token}`));
  }

  async sendInviteEmail(to: string, inviteToken: string, language: Language): Promise<void> {
    await this.send('invite', to, language, this.link(`register?invite=${inviteToken}`));
  }

  async sendPasswordResetEmail(to: string, token: string, language: Language): Promise<void> {
    await this.send('passwordReset', to, language, this.link(`reset-password?token=${token}`));
  }

  private link(path: string) {
    return `${this.configService.get<string>('CLIENT_URL')}/#/${path}`;
  }

  private async send(kind: MailKind, to: string, language: Language, ...values: string[]) {
    try {
      await this.transporter.sendMail({
        from: this.configService.get<string>('SMTP_FROM') || 'noreply@example.com',
        to,
        subject: MAIL_TEXTS[language][kind].subject,
        html: renderMail(kind, language, values),
      });
      this.logger.log(`Sent an email (${kind})`);
      this.logger.debug(`Sent an email (${kind}) to ${to}`);
    } catch (error) {
      logFailure(this.logger, `Failed to send an email (${kind})`, error);
      throw error;
    }
  }
}
