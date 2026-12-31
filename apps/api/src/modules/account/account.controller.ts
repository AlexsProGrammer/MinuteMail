import { Body, Controller, Delete, Get, HttpCode, Req, Res, StreamableFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { AuthenticatedRequest } from '../../common/request-user';
import { sessionCookie } from '../../common/session-cookie';
import { AccountService } from './account.service';
import { DeleteAccountDto } from './account.dto';

@Controller('account')
export class AccountController {
  constructor(
    private account: AccountService,
    private config: ConfigService,
  ) {}

  @Throttle({ default: { limit: 1, ttl: 60 * 60_000 } })
  @Get('export')
  async export(@Req() req: AuthenticatedRequest) {
    return new StreamableFile(await this.account.export(req.user.id), {
      type: 'application/zip',
      disposition: 'attachment; filename="minutemail-export.zip"',
    });
  }

  // Also limits how fast a password can be guessed with a stolen session.
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  @HttpCode(204)
  @Delete()
  async remove(
    @Req() req: AuthenticatedRequest,
    @Body() { password }: DeleteAccountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.account.removeOwn(req.user.id, password);
    const { name, options } = sessionCookie(this.config.get<string>('CLIENT_URL'));
    res.clearCookie(name, options);
  }
}
