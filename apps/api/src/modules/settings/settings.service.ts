import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountTokensService, RESEND_WAIT_SECONDS } from '../account-tokens/account-tokens.service';
import { EmailSenderService } from '../email-sender/email-sender.service';
import { SessionsService } from '../sessions/sessions.service';
import { ConfigService } from '@nestjs/config';
import { assertNotOwnAddress } from '../../common/account-rules';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class SettingsService {
  constructor(
    private prisma: PrismaService,
    private emailSender: EmailSenderService,
    private sessions: SessionsService,
    private config: ConfigService,
    private tokens: AccountTokensService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        isMasterAdmin: true,
        emailVerified: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const pending = await this.tokens.findPending('change_email', userId);
    return { ...user, pendingEmail: pending?.email ?? null };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string, sessionId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      throw new ForbiddenException('Current password is incorrect');
    }

    const salt = await bcrypt.genSalt();
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });
    // Links asked for before the change no longer work.
    await this.tokens.invalidate(userId, ['change_email', 'reset_password']);
    // Whoever else is logged in with the old password is logged out.
    await this.sessions.revokeAll(userId, sessionId);

    return { message: 'Password updated successfully' };
  }

  /** Sends a link to the new address. The old one stays until the link is opened. */
  async requestEmailChange(userId: string, newEmail: string, password: string) {
    this.emailSender.assertEnabled();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    // Not 401, which the client takes for an ended session.
    if (!(await bcrypt.compare(password, user.password))) {
      throw new ForbiddenException('Current password is incorrect');
    }
    assertNotOwnAddress(newEmail, this.config.get<string>('DOMAIN'));
    if (newEmail === user.email) throw new BadRequestException('This is your address already');
    if (await this.prisma.user.findUnique({ where: { email: newEmail } })) {
      throw new BadRequestException('Email is already in use');
    }

    const token = await this.tokens.issue('change_email', userId, newEmail);
    try {
      await this.emailSender.sendEmailChangeEmail(newEmail, token);
    } catch {
      await this.tokens.invalidate(userId, ['change_email']);
      throw new BadRequestException('The email could not be sent. Please try again later.');
    }
    return { retryAfter: RESEND_WAIT_SECONDS };
  }

  async cancelEmailChange(userId: string) {
    await this.tokens.invalidate(userId, ['change_email']);
  }
}
