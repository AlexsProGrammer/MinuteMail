import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedRequest } from '../../common/request-user';
import { DisableDto, EnableDto, SetupDto } from './two-factor.dto';
import { TwoFactorService } from './two-factor.service';

// Limits how fast a password or code can be guessed with a stolen session.
@Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
@Controller('settings/2fa')
export class TwoFactorController {
  constructor(private twoFactor: TwoFactorService) {}

  @HttpCode(200)
  @Post('setup')
  setup(@Req() req: AuthenticatedRequest, @Body() { password }: SetupDto) {
    return this.twoFactor.setup(req.user.id, password);
  }

  @HttpCode(200)
  @Post('enable')
  enable(@Req() req: AuthenticatedRequest, @Body() { code }: EnableDto) {
    return this.twoFactor.enable(req.user.id, code, req.sessionId);
  }

  @HttpCode(204)
  @Post('disable')
  async disable(@Req() req: AuthenticatedRequest, @Body() { password, code }: DisableDto) {
    await this.twoFactor.disable(req.user.id, password, code);
  }
}
