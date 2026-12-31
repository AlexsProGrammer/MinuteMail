import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as cookieParser from 'cookie-parser';
import { Subscription } from 'rxjs';
import { Server, Socket } from 'socket.io';
import { sessionCookie } from '../../common/session-cookie';
import { LiveService } from '../live/live.service';
import { AliasesService } from '../aliases/aliases.service';
import { SessionsService } from '../sessions/sessions.service';

@WebSocketGateway()
export class EmailsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EmailsGateway.name);
  private readonly subscriptions = new Subscription();

  constructor(
    private live: LiveService,
    private sessions: SessionsService,
    private aliases: AliasesService,
    private config: ConfigService,
  ) {}

  afterInit(server: Server) {
    const { name } = sessionCookie(this.config.get<string>('CLIENT_URL'));
    const parseCookies = cookieParser();

    server.use((socket, next) => {
      const request = socket.request as any;
      parseCookies(request, undefined, async () => {
        try {
          const session = await this.sessions.find(request.cookies?.[name]);
          if (!session) return next(new Error('Unauthorized'));
          socket.data.user = session.user;
          socket.data.sessionId = session.id;
          next();
        } catch (error) {
          this.logger.error('Could not check the session of a socket', error);
          next(new Error('Unauthorized'));
        }
      });
    });

    this.subscriptions.add(
      this.sessions.ended$.subscribe((ids) => {
        server.in(ids.map((id) => `session:${id}`)).disconnectSockets(true);
      }),
    );
    this.subscriptions.add(
      this.live.events$.subscribe(({ room, event, payload }) => server.to(room).emit(event, payload)),
    );
  }

  onModuleDestroy() {
    this.subscriptions.unsubscribe();
  }

  async handleConnection(client: Socket) {
    const { sessionId, user } = client.data;
    client.join([`session:${sessionId}`, `user:${user.id}`]);
    this.logger.log(`Client connected: ${client.id}`);
    // The session may have ended between the check and joining its room.
    if (!(await this.sessions.exists(sessionId))) client.disconnect(true);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  // Both are answered through the acknowledgement. Joining twice does no harm.
  @SubscribeMessage('join_alias')
  async handleJoinAlias(
    @MessageBody() data: { aliasId?: unknown },
    @ConnectedSocket() client: Socket,
  ) {
    const aliasId = data?.aliasId;
    if (typeof aliasId !== 'string') return { ok: false };
    try {
      await this.aliases.getOwned(aliasId, client.data.user.id);
    } catch {
      return { ok: false };
    }

    client.join(`alias:${aliasId}`);
    this.logger.log(`Client ${client.id} joined room alias:${aliasId}`);
    return { ok: true };
  }

  @SubscribeMessage('leave_alias')
  handleLeaveAlias(
    @MessageBody() data: { aliasId?: unknown },
    @ConnectedSocket() client: Socket,
  ) {
    if (typeof data?.aliasId !== 'string') return { ok: false };
    client.leave(`alias:${data.aliasId}`);
    return { ok: true };
  }
}
