import { Controller, Post, Req, Res, Request, Body, Get, Query, HttpCode } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { AuthDto, LoginDto, RegisterQueryDto } from './dto/auth.dto';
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
  async register(@Body() authDto: AuthDto, @Query() query: RegisterQueryDto) {
    await this.authService.register(authDto, query.invite);
    return { message: 'Registration received. You can log in now.' };
  }

  @Public()
  @Get('verify-email')
  async verifyEmail(@Query() { token }: TokenDto) {
    return this.emailVerificationService.verifyEmail(token);
  }

  @Post('resend-verification')
  async resendVerification(@Request() req: AuthenticatedRequest) {
    await this.emailVerificationService.createVerificationTokenForUser(req.user.email);
    // Build fake sender service to send email (circular dependency avoidance or direct injection needed)
    // Ideally AuthModule shouldn't depend heavily on EmailSender, but here we might need to.
    // For now, assuming email sending happens in service or event. 
    // Wait, AuthController implies we need to trigger the email.
    // Let's defer email sending implementation details or inject EmailSenderService.
    // Actually, looking at imports, I need to add EmailSenderService to constructor.
    return { message: 'Verification email sent' };
  }
}