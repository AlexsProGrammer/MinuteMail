import { Module } from '@nestjs/common';
import { InvitesModule } from '../invites/invites.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { EmailVerificationService } from './email-verification.service';

@Module({
  imports: [UsersModule, InvitesModule],
  providers: [AuthService, EmailVerificationService],
  controllers: [AuthController],
  exports: [AuthService, EmailVerificationService],
})
export class AuthModule {}
