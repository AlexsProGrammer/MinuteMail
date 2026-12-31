import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC } from '../../common/public.decorator';
import { sessionCookie } from '../../common/session-cookie';
import { SessionsService } from './sessions.service';

/** Guards every HTTP route. Sockets are checked by the gateway. */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly cookieName: string;

  constructor(
    private sessions: SessionsService,
    private reflector: Reflector,
    config: ConfigService,
  ) {
    this.cookieName = sessionCookie(config.get<string>('CLIENT_URL')).name;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const request = context.switchToHttp().getRequest();
    const session = await this.sessions.find(request.cookies?.[this.cookieName]);
    if (session) {
      request.user = session.user;
      request.sessionId = session.id;
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    throw new UnauthorizedException({ code: 'login_required' });
  }
}
