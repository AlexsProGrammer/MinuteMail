import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { envSchema } from './config/env.schema';
import { RateLimitModule } from './modules/rate-limit/rate-limit.module';
import { RedisThrottlerStorage } from './modules/rate-limit/redis-throttler.storage';
import { UserThrottlerGuard } from './modules/rate-limit/user-throttler.guard';
import { SessionGuard } from './modules/sessions/session.guard';
import { SessionsModule } from './modules/sessions/sessions.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './modules/users/users.module';
import { AliasesModule } from './modules/aliases/aliases.module';
import { EmailsModule } from './modules/emails/emails.module';
import { AuthModule } from './modules/auth/auth.module';
import { SmtpModule } from './modules/smtp/smtp.module';
import { GatewayModule } from './modules/gateway/gateway.module';
import { CleanupModule } from './modules/cleanup/cleanup.module';
import { RedisModule } from './modules/redis/redis.module';
import { LiveModule } from './modules/live/live.module';
import { StatusModule } from './modules/status/status.module';
import { SettingsModule } from './modules/settings/settings.module';
import { InvitesModule } from './modules/invites/invites.module';
import { EmailSenderModule } from './modules/email-sender/email-sender.module';
import { AccountTokensModule } from './modules/account-tokens/account-tokens.module';
import { AdminModule } from './modules/admin/admin.module';
import { AppConfigModule } from './modules/app-config/app-config.module';
import { AccountModule } from './modules/account/account.module';
import { TwoFactorModule } from './modules/two-factor/two-factor.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envSchema,
      // The second file is the shared .env in the repository root (local development).
      envFilePath: ['.env', '../../.env'],
    }),
    PrismaModule,
    // Default limit per route; some routes set a stricter one.
    ThrottlerModule.forRootAsync({
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        storage,
        throttlers: [{ ttl: 60_000, limit: 120 }],
      }),
    }),
    RateLimitModule,
    SessionsModule,
    LiveModule,
    ScheduleModule.forRoot(),
    AuthModule,
    UsersModule,
    AliasesModule,
    EmailsModule,
    SmtpModule,
    GatewayModule,
    CleanupModule,
    RedisModule,
    StatusModule,
    SettingsModule,
    InvitesModule,
    EmailSenderModule,
    AppConfigModule,
    AccountTokensModule,
    AdminModule,
    AccountModule,
    TwoFactorModule,
  ],
  controllers: [],
  providers: [
    // In this order: the rate limit counts per user once the session is known.
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: UserThrottlerGuard },
  ],
})
export class AppModule {}