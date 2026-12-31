import { Public } from '../../common/public.decorator';
import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailSenderService } from '../email-sender/email-sender.service';

// Public settings the client needs before anyone is logged in.
@Public()
@Controller('config')
export class AppConfigController {
  constructor(
    private configService: ConfigService,
    private emailSender: EmailSenderService,
  ) {}

  @Get()
  getConfig() {
    return {
      mailDomain: this.configService.get<string>('DOMAIN'),
      registrationOpen: this.configService.get<boolean>('REGISTER'),
      mailEnabled: this.emailSender.enabled,
    };
  }
}
