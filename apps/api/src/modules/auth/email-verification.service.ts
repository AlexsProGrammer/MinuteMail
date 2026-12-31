import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountTokensService, RESEND_WAIT_SECONDS } from '../account-tokens/account-tokens.service';
import { EmailSenderService } from '../email-sender/email-sender.service';
import { logFailure } from '../../common/log-failure';
import { Language, mailLanguage } from '../../common/language';

const INVALID = { code: 'link_invalid' };

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);

  constructor(
    private prisma: PrismaService,
    private tokens: AccountTokensService,
    private emailSender: EmailSenderService,
  ) {}

  /** Sends a verification link to the address of the account. */
  async send(userId: string, language: Language) {
    this.emailSender.assertEnabled();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException({ code: 'user_not_found' });
    if (user.emailVerified) throw new BadRequestException({ code: 'already_verified' });

    const token = await this.tokens.issue('verify_email', userId, user.email);
    try {
      await this.emailSender.sendVerificationEmail(user.email, token, language);
    } catch {
      throw new BadRequestException({ code: 'email_not_sent' });
    }
    return { retryAfter: RESEND_WAIT_SECONDS };
  }

  /** Opens a link that confirms the address of the account, or a new one. */
  async verify(token: string, acceptLanguage?: string) {
    const oldEmail = await this.prisma
      .$transaction(async (tx) => {
        const used = await this.tokens.consume(['verify_email', 'change_email'], token, tx);
        if (!used) throw new BadRequestException(INVALID);

        if (used.type === 'verify_email') {
          // Only the address the link was sent to.
          const { count } = await tx.user.updateMany({
            where: { id: used.userId, email: used.email },
            data: { emailVerified: true },
          });
          if (count !== 1) throw new BadRequestException(INVALID);
          return null;
        }

        const user = await tx.user.findUnique({ where: { id: used.userId } });
        if (!user?.isActive) throw new BadRequestException(INVALID);
        // Taken since the change was asked for?
        if (await tx.user.findUnique({ where: { email: used.email } })) {
          throw new BadRequestException({ code: 'email_in_use' });
        }
        await tx.user.update({
          where: { id: user.id },
          data: { email: used.email, emailVerified: true },
        });
        // Links sent to the old address must not work any more.
        await this.tokens.invalidate(user.id, ['verify_email', 'reset_password'], tx);
        return { from: user.email, to: used.email, language: user.language };
      })
      .catch((error) => {
        // Taken by a registration at the same moment.
        if ((error as { code?: string }).code === 'P2002') {
          throw new BadRequestException({ code: 'email_in_use' });
        }
        throw error;
      });

    if (oldEmail && this.emailSender.enabled) {
      this.emailSender
        .sendEmailChangedNotice(oldEmail.from, oldEmail.to, mailLanguage(oldEmail.language, acceptLanguage))
        .catch((error) => logFailure(this.logger, 'Could not send a notice', error));
    }
  }
}
