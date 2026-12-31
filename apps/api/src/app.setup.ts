import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { ErrorFilter } from './common/error.filter';
import { originCheck } from './common/origin-check';
import { SocketAdapter } from './common/socket.adapter';
import { validationError } from './common/validation';

/** Request handling shared by the server and the tests. */
export function configureApp(app: NestExpressApplication) {
  const origin = new URL(app.get(ConfigService).get<string>('CLIENT_URL')).origin;

  // HSTS is set by the TLS proxy, which knows whether the site uses HTTPS.
  app.use(helmet({ strictTransportSecurity: false }));
  app.use(originCheck(origin));
  app.use(cookieParser());
  app.useWebSocketAdapter(new SocketAdapter(app, origin));
  app.useGlobalFilters(new ErrorFilter(app.getHttpAdapter()));

  // The client and the API share one address (/api), so no CORS headers are needed.
  app.setGlobalPrefix('api');

  // Behind the reverse proxies, take the visitor's address from X-Forwarded-For,
  // so that rate limits apply per visitor and not to the proxy.
  app.set('trust proxy', ['loopback', 'uniquelocal']);

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true, // Reject properties that are not in the DTO
    transform: true,
    exceptionFactory: validationError,
  }));
}
