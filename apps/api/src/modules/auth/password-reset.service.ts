import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { isOwnAddress } from '../../common/account-rules';
import { PrismaService } from '../../prisma/prisma.service';
import { AccountTokensService, SendLimitException } from '../account-tokens/account-tokens.service';
import { EmailSenderService } from '../email-sender/email-sender.service';
import { SessionsService } from '../sessions/sessions.service';
import { logFailure } from '../../common/log-failure';
import { mailLanguage } from '../../common/language';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private prisma: PrismaService,
    private tokens: AccountTokensService,
    private emailSender: EmailSenderService,
    private sessions: SessionsService,
    private config: ConfigService,
  ) {}

  /**
   * Sends a link if there is such an account. Returns before anything is looked up,
   * so that neither the answer nor its time reveals whether it exists.
   */
  request(email: string, acceptLanguage?: string) {
    if (!this.emailSender.enabled) return;
    this.send(email, acceptLanguage).catch((error) => {
      if (error instanceof SendLimitException) return;
      logFailure(this.logger, 'Could not send a password reset link', error);
    });
  }

  /** Sends a link to the account. Throws if there are too many emails. */
  async send(email: string, acceptLanguage?: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.isActive || isOwnAddress(user.email, this.config.get<string>('DOMAIN'))) return;
    const token = await this.tokens.issue('reset_password', user.id, user.email);
    await this.emailSender.sendPasswordResetEmail(user.email, token, mailLanguage(user.language, acceptLanguage));
  }

  /** Sets a new password and logs the account out everywhere. */
  async reset(token: string, password: string) {
    const hash = await bcrypt.hash(password, await bcrypt.genSalt());

    const userId = await this.prisma.$transaction(async (tx) => {
      const used = await this.tokens.consume('reset_password', token, tx);
      const { count } = used
        ? await tx.user.updateMany({
            // Only while the account still has the address the link was sent to.
            where: { id: used.userId, email: used.email },
            data: { password: hash },
          })
        : { count: 0 };
      if (count !== 1) throw new BadRequestException({ code: 'link_invalid' });
      await this.tokens.invalidate(used.userId, ['reset_password', 'change_email'], tx);
      return used.userId;
    });
    await this.sessions.revokeAll(userId);
  }
}
