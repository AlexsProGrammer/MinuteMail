import { Module } from '@nestjs/common';
import { InvitesModule } from '../invites/invites.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordResetService } from './password-reset.service';
import { EmailVerificationService } from './email-verification.service';

@Module({
  imports: [UsersModule, InvitesModule],
  providers: [AuthService, EmailVerificationService, PasswordResetService],
  controllers: [AuthController],
  exports: [AuthService, EmailVerificationService, PasswordResetService],
})
export class AuthModule {}
