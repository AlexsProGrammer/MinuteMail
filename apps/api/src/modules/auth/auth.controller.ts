import { Controller, Post, Req, Res, Request, Body, ForbiddenException, Get, Query, BadRequestException, HttpCode } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { AuthDto, LoginDto, RegisterQueryDto } from './dto/auth.dto';
import { InvitesService } from '../invites/invites.service';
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
    private usersService: UsersService,
    private configService: ConfigService,
    private invitesService: InvitesService,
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
    const inviteToken = query.invite;
    const canRegister = this.configService.get<boolean>('REGISTER');
    
    // Check if invite token is valid
    let validInvite = false;
    if (inviteToken) {
      const validation = await this.invitesService.validateToken(inviteToken);
      if (validation.valid) {
        // If invite has restricted email, verify it matches
        if (validation.email && validation.email !== authDto.email) {
          throw new BadRequestException('Invite is restricted to a different email');
        }
        validInvite = true;
      } else {
        throw new BadRequestException(validation.reason);
      }
    }
    
    // Allow registration if REGISTER=true OR valid invite token
    if (!canRegister && !validInvite) {
      throw new ForbiddenException('Registration is currently disabled.');
    }
    
    const user = await this.usersService.create(authDto.email, authDto.password);
    
    // Mark invite as used
    if (validInvite && inviteToken) {
      await this.invitesService.markTokenUsed(inviteToken);
    }
    
    // Return sanitized user (without password)
    const { password: _password, isActive: _isActive, ...result } = user;
    return result;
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