import { Module } from '@nestjs/common';
import { LegalModule } from '../legal/legal.module';
import { AppConfigController } from './app-config.controller';

@Module({
  imports: [LegalModule],
  controllers: [AppConfigController],
})
export class AppConfigModule {}
