import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { assertNotOwnAddress } from '../../common/account-rules';
import { EmailSenderService } from '../email-sender/email-sender.service';
import { InvitesService } from '../invites/invites.service';
import { UsersService } from '../users/users.service';
import { AuthDto } from './dto/auth.dto';
import { logFailure } from '../../common/log-failure';
import { mailLanguage } from '../../common/language';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  // Compared for unknown addresses, so that the answer takes the same time.
  private readonly dummyHash = bcrypt.hash(randomBytes(32).toString('hex'), 10);

  constructor(
    private usersService: UsersService,
    private invitesService: InvitesService,
    private emailSender: EmailSenderService,
    private config: ConfigService,
  ) {}

  /**
   * Creates an account. With open registration the answer is the same for a taken
   * address, so that nobody learns who has an account; its owner gets a notice.
   */
  async register({ email, password }: AuthDto, inviteToken?: string, acceptLanguage?: string) {
    let validInvite = false;
    if (inviteToken) {
      const validation = await this.invitesService.validateToken(inviteToken);
      if (!validation.valid) throw new BadRequestException({ code: validation.reason });
      if (validation.email && validation.email.toLowerCase() !== email) {
        throw new BadRequestException({ code: 'invite_other_email' });
      }
      validInvite = true;
    }
    if (!this.config.get<boolean>('REGISTER') && !validInvite) {
      throw new ForbiddenException({ code: 'registration_closed' });
    }
    assertNotOwnAddress(email, this.config.get<string>('DOMAIN'));

    try {
      await this.usersService.create(
        email,
        password,
        validInvite
          ? {
              redeem: async (tx) => {
                const invite = await this.invitesService.redeem(tx, inviteToken);
                // The link reached the mailbox of this address.
                return { verified: invite.emailSent && invite.email === email };
              },
              used: (tx, userId) =>
                tx.inviteToken.update({ where: { token: inviteToken }, data: { usedByUserId: userId } }),
            }
          : undefined,
      );
    } catch (error) {
      if (validInvite || !(error instanceof ConflictException)) throw error;
      this.notifyTakenAddress(email, acceptLanguage);
    }
  }

  // Not awaited: the response time must not depend on the outgoing mail server.
  private notifyTakenAddress(email: string, acceptLanguage?: string) {
    if (!this.emailSender.enabled) return;
    this.usersService
      .findByEmail(email)
      .then((owner) =>
        this.emailSender.sendAlreadyRegisteredNotice(email, mailLanguage(owner?.language, acceptLanguage)),
      )
      .catch((error) => logFailure(this.logger, 'Could not send a notice', error));
  }

  /** The user with this password. Every failure gives the same answer. */
  async validateUser(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    const matches = await bcrypt.compare(password, user?.password ?? (await this.dummyHash));
    if (!user || !matches || !user.isActive) {
      throw new UnauthorizedException({ code: 'wrong_login' });
    }
    const { id, isMasterAdmin, emailVerified, language } = user;
    return {
      user: { id, email: user.email, isMasterAdmin, emailVerified, language },
      needsSecondFactor: !!user.totpEnabledAt,
    };
  }
}
