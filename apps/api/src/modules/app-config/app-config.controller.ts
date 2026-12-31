import { Public } from '../../common/public.decorator';
import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { graceMs } from '../../common/alias-state';
import { maxAliases } from '../../common/alias-limit';
import { LegalService } from '../legal/legal.service';
import { EmailSenderService } from '../email-sender/email-sender.service';

// Public settings the client needs before anyone is logged in.
@Public()
@Controller('config')
export class AppConfigController {
  constructor(
    private configService: ConfigService,
    private emailSender: EmailSenderService,
    private legal: LegalService,
  ) {}

  @Get()
  getConfig() {
    return {
      mailDomain: this.configService.get<string>('DOMAIN'),
      registrationOpen: this.configService.get<boolean>('REGISTER'),
      mailEnabled: this.emailSender.enabled,
      // The client counts down with this clock, not with the one of the device.
      serverTime: new Date().toISOString(),
      aliasGraceHours: graceMs(this.configService) / 3_600_000,
      maxAliases: maxAliases(this.configService),
      legal: this.legal.available(),
    };
  }
}
