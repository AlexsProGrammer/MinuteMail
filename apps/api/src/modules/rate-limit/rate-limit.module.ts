import { Global, Module } from '@nestjs/common';
import { LoginLimiter } from './login-limiter.service';
import { RedisThrottlerStorage } from './redis-throttler.storage';

@Global()
@Module({
  providers: [LoginLimiter, RedisThrottlerStorage],
  exports: [LoginLimiter, RedisThrottlerStorage],
})
export class RateLimitModule {}
