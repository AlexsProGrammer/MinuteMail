import { Controller, Post, Req, Res, Body, Get, Query, Headers, HttpCode } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { PasswordResetService } from './password-reset.service';
import { AuthDto, ForgotPasswordDto, LoginDto, RegisterQueryDto, ResetPasswordDto } from './dto/auth.dto';
import { EmailVerificationService } from './email-verification.service';
import { SessionsService, SESSION_LIFETIME_MS } from '../sessions/sessions.service';
import { LoginLimiter } from '../rate-limit/login-limiter.service';
import { Public } from '../../common/public.decorator';
import { AuthenticatedRequest } from '../../common/request-user';
import { sessionCookie } from '../../common/session-cookie';
import { TokenDto } from '../../common/token.dto';

@Controller('auth')
export class AuthController {
  private readonly cookie: ReturnType<typeof sessionCookie>;

  constructor(
    private authService: AuthService,
    configService: ConfigService,
    private emailVerificationService: EmailVerificationService,
    private sessions: SessionsService,
    private loginLimiter: LoginLimiter,
    private passwordReset: PasswordResetService,
  ) {
    this.cookie = sessionCookie(configService.get<string>('CLIENT_URL'));
  }

  @Public()
  @HttpCode(200)
  @Post('login')
  async login(
    @Body() { email, password }: LoginDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.loginLimiter.attempt(email, req.ip);
    const user = await this.authService.validateUser(email, password);
    await this.loginLimiter.succeeded(email, req.ip);

    // A new login replaces the session this browser had before.
    if (req.sessionId) await this.sessions.revoke(req.sessionId);
    const token = await this.sessions.create(user.id, req.headers['user-agent']);
    res.cookie(this.cookie.name, token, { ...this.cookie.options, maxAge: SESSION_LIFETIME_MS });
    return { user };
  }

  @HttpCode(204)
  @Post('logout')
  async logout(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response) {
    await this.sessions.revoke(req.sessionId);
    res.clearCookie(this.cookie.name, this.cookie.options);
  }

  @HttpCode(204)
  @Post('logout-all')
  async logoutAll(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response) {
    await this.sessions.revokeAll(req.user.id);
    res.clearCookie(this.cookie.name, this.cookie.options);
  }

  @Public()
  @Get('me')
  me(@Req() req: AuthenticatedRequest) {
    return { user: req.user ?? null };
  }

  @Public()
  // Per address, also for visitors who are logged in.
  @Throttle({ default: { limit: 5, ttl: 60 * 60_000, getTracker: (req) => req.ip } })
  @Post('register')
  async register(
    @Body() authDto: AuthDto,
    @Query() query: RegisterQueryDto,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    await this.authService.register(authDto, query.invite, acceptLanguage);
    return {};
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000, getTracker: (req) => req.ip } })
  @HttpCode(202)
  @Post('forgot-password')
  forgotPassword(@Body() { email }: ForgotPasswordDto, @Headers('accept-language') acceptLanguage?: string) {
    this.passwordReset.request(email, acceptLanguage);
    return {};
  }

  @Public()
  @HttpCode(204)
  @Post('reset-password')
  async resetPassword(@Body() { token, password }: ResetPasswordDto) {
    await this.passwordReset.reset(token, password);
  }

  @Public()
  @HttpCode(204)
  @Post('verify-email')
  async verifyEmail(@Body() { token }: TokenDto, @Headers('accept-language') acceptLanguage?: string) {
    await this.emailVerificationService.verify(token, acceptLanguage);
  }
}
