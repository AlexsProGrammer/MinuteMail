import { Controller, Get, Post, Patch, Body, Request } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ChangeEmailDto } from './dto/change-email.dto';

@Controller('settings')
export class SettingsController {
  constructor(private settingsService: SettingsService) {}

  @Get('profile')
  async getProfile(@Request() req) {
    return this.settingsService.getProfile(req.user.id);
  }

  @Patch('password')
  async changePassword(@Request() req, @Body() dto: ChangePasswordDto) {
    return this.settingsService.changePassword(
      req.user.id,
      dto.currentPassword,
      dto.newPassword,
      req.sessionId,
    );
  }

  @Patch('email')
  async requestEmailChange(@Request() req, @Body() dto: ChangeEmailDto) {
    return this.settingsService.requestEmailChange(req.user.id, dto.newEmail);
  }

  @Post('send-verification')
  async sendVerificationEmail(@Request() req) {
    return this.settingsService.sendVerificationEmail(req.user.id);
  }
}
