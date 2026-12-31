import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get<ConfigService>(ConfigService);
  const port = configService.get<number>('PORT');

  const debug = configService.get<string>('LOG_LEVEL') === 'debug';
  app.useLogger(['fatal', 'error', 'warn', 'log', ...(debug ? (['debug'] as const) : [])]);

  configureApp(app);

  // Close connections cleanly when the container is stopped.
  app.enableShutdownHooks();

  await app.listen(port);
  console.log(`Application is running on: ${await app.getUrl()}`);
}
bootstrap();
