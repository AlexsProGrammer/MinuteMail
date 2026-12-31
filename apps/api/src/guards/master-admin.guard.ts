import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MasterAdminGuard implements CanActivate {
  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const userId = request.user?.id;

    if (!userId) {
      throw new ForbiddenException({ code: 'login_required' });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isMasterAdmin: true, isActive: true, totpEnabledAt: true },
    });

    if (!user?.isMasterAdmin || !user.isActive) {
      throw new ForbiddenException({ code: 'admin_required' });
    }

    if (this.config.get<boolean>('ADMIN_REQUIRE_2FA') && !user.totpEnabledAt) {
      throw new ForbiddenException({ code: 'two_factor_required' });
    }

    return true;
  }
}
