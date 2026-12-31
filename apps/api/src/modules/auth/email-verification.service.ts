import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountTokensService, RESEND_WAIT_SECONDS } from '../account-tokens/account-tokens.service';
import { EmailSenderService } from '../email-sender/email-sender.service';

const INVALID = 'This link is invalid or has expired';

@Injectable()
export class EmailVerificationService {
  constructor(
    private prisma: PrismaService,
    private tokens: AccountTokensService,
    private emailSender: EmailSenderService,
  ) {}

  /** Sends a verification link to the address of the account. */
  async send(userId: string) {
    this.emailSender.assertEnabled();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.emailVerified) throw new BadRequestException('Email is already verified');

    const token = await this.tokens.issue('verify_email', userId, user.email);
    try {
      await this.emailSender.sendVerificationEmail(user.email, token);
    } catch {
      throw new BadRequestException('The email could not be sent. Please try again later.');
    }
    return { retryAfter: RESEND_WAIT_SECONDS };
  }

  /** Opens a verification link. */
  async verify(token: string) {
    await this.prisma.$transaction(async (tx) => {
      const used = await this.tokens.consume('verify_email', token, tx);
      if (!used) throw new BadRequestException(INVALID);
      // Only the address the link was sent to.
      const { count } = await tx.user.updateMany({
        where: { id: used.userId, email: used.email },
        data: { emailVerified: true },
      });
      if (count !== 1) throw new BadRequestException(INVALID);
    });
  }
}
