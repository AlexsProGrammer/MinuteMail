import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailSenderService } from '../email-sender/email-sender.service';
import { ConfigService } from '@nestjs/config';
import { assertNotOwnAddress } from '../../common/account-rules';
import * as crypto from 'crypto';
import { Language } from '../../common/language';

@Injectable()
export class InvitesService {
  constructor(
    private prisma: PrismaService,
    private emailSender: EmailSenderService,
    private config: ConfigService,
  ) {}

  async createInvite(creatorId: string, email?: string, expiresInDays = 7, language: Language = 'en') {
    if (email) assertNotOwnAddress(email, this.config.get<string>('DOMAIN'));

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

    const invite = await this.prisma.inviteToken.create({
      data: {
        token,
        email: email || null,
        expiresAt,
        createdBy: creatorId,
      },
    });

    // The invite is created even if the email fails; the answer says so.
    let emailSent: boolean | null = null;
    if (email) {
      emailSent = false;
      if (this.emailSender.enabled) {
        try {
          await this.emailSender.sendInviteEmail(email, token, language);
          emailSent = true;
          await this.prisma.inviteToken.update({ where: { id: invite.id }, data: { emailSent } });
        } catch {
          // Logged by the sender.
        }
      }
    }

    return {
      id: invite.id,
      token: invite.token,
      email: invite.email,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
      emailSent,
    };
  }

  async listInvites() {
    return this.prisma.inviteToken.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        token: true,
        email: true,
        expiresAt: true,
        usedAt: true,
        emailSent: true,
        createdAt: true,
      },
    });
  }

  async revokeInvite(inviteId: string) {
    const invite = await this.prisma.inviteToken.findUnique({
      where: { id: inviteId },
    });

    if (!invite) {
      throw new NotFoundException({ code: 'invite_not_found' });
    }

    await this.prisma.inviteToken.delete({
      where: { id: inviteId },
    });

    return {};
  }

  async validateToken(token: string) {
    const invite = await this.prisma.inviteToken.findUnique({
      where: { token },
    });

    if (!invite) {
      return { valid: false, reason: 'invite_invalid' };
    }

    if (invite.usedAt) {
      return { valid: false, reason: 'invite_used' };
    }

    if (new Date() > invite.expiresAt) {
      return { valid: false, reason: 'invite_expired' };
    }

    return { 
      valid: true, 
      email: invite.email,
      expiresAt: invite.expiresAt,
    };
  }

  /**
   * Uses the invite up. It works exactly once, also when requested several times at
   * once. In a transaction with the new account, so a failure leaves it valid.
   */
  async redeem(tx: Prisma.TransactionClient, token: string) {
    const { count } = await tx.inviteToken.updateMany({
      where: { token, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (count !== 1) throw new BadRequestException({ code: 'invite_invalid' });
    return tx.inviteToken.findUnique({ where: { token } });
  }
}
