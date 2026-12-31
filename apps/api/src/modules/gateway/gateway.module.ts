import { Module } from '@nestjs/common';
import { AliasesModule } from '../aliases/aliases.module';
import { EmailsGateway } from './emails.gateway';

@Module({
  imports: [AliasesModule],
  providers: [EmailsGateway],
  exports: [EmailsGateway],
})
export class GatewayModule {}
