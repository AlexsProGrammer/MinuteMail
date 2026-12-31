import { Controller, Get, Post, Patch, Body, Delete, Headers, HttpCode, Request } from '@nestjs/common';
import { EmailVerificationService } from '../auth/email-verification.service';
import { Throttle } from '@nestjs/throttler';
import { SettingsService } from './settings.service';
import { mailLanguage } from '../../common/language';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ChangeEmailDto } from './dto/change-email.dto';
import { PreferencesDto } from './dto/preferences.dto';

@Controller('settings')
export class SettingsController {
  constructor(
    private settingsService: SettingsService,
    private verification: EmailVerificationService,
  ) {}

  @Get('profile')
  async getProfile(@Request() req) {
    return this.settingsService.getProfile(req.user.id);
  }

  @HttpCode(204)
  @Patch('preferences')
  async changePreferences(@Request() req, @Body() dto: PreferencesDto) {
    await this.settingsService.setLanguage(req.user.id, dto.language);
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

  // Also limits how fast a password can be guessed with a stolen session.
  @Throttle({ default: { limit: 20, ttl: 15 * 60_000 } })
  @HttpCode(202)
  @Post('email')
  async requestEmailChange(
    @Request() req,
    @Body() dto: ChangeEmailDto,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    const language = mailLanguage(req.user.language, acceptLanguage);
    return this.settingsService.requestEmailChange(req.user.id, dto.newEmail, dto.password, language);
  }

  @HttpCode(204)
  @Delete('email')
  async cancelEmailChange(@Request() req) {
    await this.settingsService.cancelEmailChange(req.user.id);
  }

  @HttpCode(202)
  @Post('send-verification')
  async sendVerificationEmail(@Request() req, @Headers('accept-language') acceptLanguage?: string) {
    return this.verification.send(req.user.id, mailLanguage(req.user.language, acceptLanguage));
  }
}
