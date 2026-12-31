import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailSenderService } from '../email-sender/email-sender.service';
import { SessionsService } from '../sessions/sessions.service';
import { ConfigService } from '@nestjs/config';
import { assertNotOwnAddress } from '../../common/account-rules';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';

@Injectable()
export class SettingsService {
  constructor(
    private prisma: PrismaService,
    private emailSender: EmailSenderService,
    private sessions: SessionsService,
    private config: ConfigService,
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

    return user;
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
    // Whoever else is logged in with the old password is logged out.
    await this.sessions.revokeAll(userId, sessionId);

    return { message: 'Password updated successfully' };
  }

  async requestEmailChange(userId: string, newEmail: string) {
    assertNotOwnAddress(newEmail, this.config.get<string>('DOMAIN'));
    // Check if email is already taken
    const existing = await this.prisma.user.findUnique({
      where: { email: newEmail },
    });

    if (existing) {
      throw new BadRequestException('Email is already in use');
    }

    // For simplicity, directly update the email (in production, use verification)
    await this.prisma.user.update({
      where: { id: userId },
      data: { 
        email: newEmail,
        emailVerified: false, // Require re-verification
      },
    });

    return { message: 'Email updated successfully' };
  }

  async sendVerificationEmail(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.emailVerified) {
      throw new BadRequestException('Email is already verified');
    }

    // Delete any existing tokens for this user
    await this.prisma.emailVerificationToken.deleteMany({
      where: { userId },
    });

    // Generate new token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    await this.prisma.emailVerificationToken.create({
      data: {
        token,
        userId,
        expiresAt,
      },
    });

    // Send verification email
    try {
      await this.emailSender.sendVerificationEmail(user.email, token);
    } catch (error) {
      console.error('Failed to send verification email:', error);
      throw new BadRequestException('Failed to send verification email. Please check SMTP configuration.');
    }

    return { message: 'Verification email sent' };
  }
}
