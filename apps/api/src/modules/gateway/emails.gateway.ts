import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  WsException,
} from '@nestjs/websockets';
import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as cookieParser from 'cookie-parser';
import { Subscription } from 'rxjs';
import { Server, Socket } from 'socket.io';
import { sessionCookie } from '../../common/session-cookie';
import { AliasesService } from '../aliases/aliases.service';
import { SessionsService } from '../sessions/sessions.service';

@WebSocketGateway()
export class EmailsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EmailsGateway.name);
  private subscription: Subscription;

  constructor(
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

    this.subscription = this.sessions.ended$.subscribe((ids) => {
      server.in(ids.map((id) => `session:${id}`)).disconnectSockets(true);
    });
  }

  onModuleDestroy() {
    this.subscription?.unsubscribe();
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

  @SubscribeMessage('join_alias')
  async handleJoinAlias(
    @MessageBody() data: { aliasId?: unknown },
    @ConnectedSocket() client: Socket,
  ) {
    const aliasId = data?.aliasId;
    if (typeof aliasId !== 'string') throw new WsException('Alias not found');
    try {
      await this.aliases.getOwned(aliasId, client.data.user.id);
    } catch {
      throw new WsException('Alias not found');
    }

    client.join(`alias:${aliasId}`);
    this.logger.log(`Client ${client.id} joined room alias:${aliasId}`);
    return { event: 'joined_alias', data: { aliasId } };
  }

  @SubscribeMessage('leave_alias')
  handleLeaveAlias(
    @MessageBody() data: { aliasId?: unknown },
    @ConnectedSocket() client: Socket,
  ) {
    if (typeof data?.aliasId !== 'string') return;
    client.leave(`alias:${data.aliasId}`);
    return { event: 'left_alias', data: { aliasId: data.aliasId } };
  }
}
