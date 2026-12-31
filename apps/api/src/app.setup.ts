import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';

/** Request handling shared by the server and the tests. */
export function configureApp(app: NestExpressApplication) {
  // The client and the API share one address (/api), so no CORS headers are needed.
  app.setGlobalPrefix('api');

  // Behind the reverse proxies, take the visitor's address from X-Forwarded-For,
  // so that rate limits apply per visitor and not to the proxy.
  app.set('trust proxy', 'loopback, uniquelocal');

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, // Strip properties not in DTO
    transform: true,
  }));
}
