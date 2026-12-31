import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AliasesModule } from '../aliases/aliases.module';
import { EmailsModule } from '../emails/emails.module';
import { SenderCheck } from './sender-check';
import { SmtpService } from './smtp.service';

@Module({
  imports: [
    ConfigModule,
    AliasesModule,
    EmailsModule,
  ],
  providers: [SmtpService, SenderCheck],
})
export class SmtpModule {}