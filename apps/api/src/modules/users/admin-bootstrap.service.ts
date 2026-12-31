import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { isOwnAddress, normalizeEmail } from '../../common/account-rules';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AdminBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminBootstrapService.name);

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    const adminCount = await this.prisma.user.count({ where: { isMasterAdmin: true } });
    if (adminCount > 0) return;

    const configured = this.configService.get<string>('ADMIN_EMAIL');
    const email = configured && normalizeEmail(configured);
    const password = this.configService.get<string>('ADMIN_PASSWORD');

    if (!email || !password) {
      this.logger.warn(
        'No admin account exists. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart, ' +
          'or run "pnpm --filter api admin:promote <email>" for an existing user.',
      );
      return;
    }

    if (isOwnAddress(email, this.configService.get<string>('DOMAIN'))) {
      this.logger.warn('No admin account was created: ADMIN_EMAIL is a temporary address of this service.');
      return;
    }

    // Never promote an existing account automatically: whoever registered this
    // address does not necessarily know ADMIN_PASSWORD.
    if (await this.prisma.user.findUnique({ where: { email } })) {
      this.logger.warn(
        'No admin account exists, but ADMIN_EMAIL is already registered and was not promoted. ' +
          'If it is yours, run "pnpm --filter api admin:promote <email>".',
      );
      return;
    }

    await this.prisma.user.create({
      data: {
        email,
        password: await bcrypt.hash(password, await bcrypt.genSalt()),
        isMasterAdmin: true,
      },
    });
    this.logger.log('Created the admin account of ADMIN_EMAIL');
  }
}
