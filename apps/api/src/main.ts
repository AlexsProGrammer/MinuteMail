import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get<ConfigService>(ConfigService);
  const port = configService.get<number>('PORT');

  // The client and the API share one address (/api), so no CORS headers are needed.
  app.setGlobalPrefix('api');

  // Behind the reverse proxies, take the visitor's address from X-Forwarded-For,
  // so that rate limits apply per visitor and not to the proxy.
  app.set('trust proxy', 'loopback, uniquelocal');

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, // Strip properties not in DTO
    transform: true,
  }));

  // Close connections cleanly when the container is stopped.
  app.enableShutdownHooks();

  await app.listen(port);
  console.log(`Application is running on: ${await app.getUrl()}`);
}
bootstrap();
