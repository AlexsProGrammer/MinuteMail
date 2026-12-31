import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { logFailure } from '../../common/log-failure';

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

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

  async sendEmailChangeEmail(to: string, token: string): Promise<void> {
    const url = `${this.configService.get<string>('CLIENT_URL')}/#/verify-email?token=${token}`;
    await this.transporter.sendMail({
      from: this.configService.get<string>('SMTP_FROM') || 'noreply@example.com',
      to,
      subject: 'Confirm your new email address',
      html: `
        <p>Click the link below to use this address for your MinuteMail account:</p>
        <a href="${url}">${url}</a>
        <p>This link will expire in 24 hours. If you did not ask for this, ignore this email.</p>
      `,
    });
  }

  async sendEmailChangedNotice(to: string, newEmail: string): Promise<void> {
    await this.transporter.sendMail({
      from: this.configService.get<string>('SMTP_FROM') || 'noreply@example.com',
      to,
      subject: 'Your email address was changed',
      html: `
        <p>The address of your MinuteMail account was changed to ${escapeHtml(newEmail)}.</p>
        <p>If that was not you, contact the administrator of the service.</p>
      `,
    });
  }

  assertEnabled() {
    if (!this.enabled) throw new BadRequestException('This server sends no email');
  }

  async sendAlreadyRegisteredNotice(to: string): Promise<void> {
    const clientUrl = this.configService.get<string>('CLIENT_URL');
    await this.transporter.sendMail({
      from: this.configService.get<string>('SMTP_FROM') || 'noreply@example.com',
      to,
      subject: 'You already have an account',
      html: `
        <p>Someone tried to register on MinuteMail with this address, which already has an account.</p>
        <p>If that was you, log in here: <a href="${clientUrl}/#/login">${clientUrl}/#/login</a></p>
        <p>Forgot your password? <a href="${clientUrl}/#/forgot-password">${clientUrl}/#/forgot-password</a></p>
        <p>Otherwise you can ignore this email.</p>
      `,
    });
  }

  async sendVerificationEmail(to: string, token: string): Promise<void> {
    const clientUrl = this.configService.get<string>('CLIENT_URL');
    const verifyUrl = `${clientUrl}/#/verify-email?token=${token}`;

    try {
      await this.transporter.sendMail({
        from: this.configService.get<string>('SMTP_FROM') || 'noreply@example.com',
        to,
        subject: 'Verify your email address',
        html: `
          <h2>Email Verification</h2>
          <p>Click the link below to verify your email address:</p>
          <a href="${verifyUrl}">${verifyUrl}</a>
          <p>This link will expire in 24 hours.</p>
        `,
      });
      this.logger.log('Verification email sent');
      this.logger.debug(`Verification email sent to ${to}`);
    } catch (error) {
      logFailure(this.logger, 'Failed to send verification email', error);
      throw error;
    }
  }

  async sendInviteEmail(to: string, inviteToken: string): Promise<void> {
    const clientUrl = this.configService.get<string>('CLIENT_URL');
    const inviteUrl = `${clientUrl}/#/register?invite=${inviteToken}`;

    try {
      await this.transporter.sendMail({
        from: this.configService.get<string>('SMTP_FROM') || 'noreply@example.com',
        to,
        subject: 'You have been invited to MinuteMail',
        html: `
          <h2>Invitation to MinuteMail</h2>
          <p>You have been invited to create an account on MinuteMail.</p>
          <p>Click the link below to register:</p>
          <a href="${inviteUrl}">${inviteUrl}</a>
          <p>This invitation will expire in 7 days.</p>
        `,
      });
      this.logger.log('Invite email sent');
      this.logger.debug(`Invite email sent to ${to}`);
    } catch (error) {
      logFailure(this.logger, 'Failed to send invite email', error);
      throw error;
    }
  }

  async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    const clientUrl = this.configService.get<string>('CLIENT_URL');
    const resetUrl = `${clientUrl}/#/reset-password?token=${token}`;

    try {
      await this.transporter.sendMail({
        from: this.configService.get<string>('SMTP_FROM') || 'noreply@example.com',
        to,
        subject: 'Reset your password',
        html: `
          <h2>Password Reset</h2>
          <p>Click the link below to reset your password:</p>
          <a href="${resetUrl}">${resetUrl}</a>
          <p>This link will expire in 1 hour.</p>
        `,
      });
      this.logger.log('Password reset email sent');
      this.logger.debug(`Password reset email sent to ${to}`);
    } catch (error) {
      logFailure(this.logger, 'Failed to send password reset email', error);
      throw error;
    }
  }
}
