import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { Injectable, Logger } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import { RedisService } from '../redis/redis.service';

type Record = Awaited<ReturnType<ThrottlerStorage['increment']>>;

/** Keeps the counters in Redis. While Redis is down, requests pass. */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private storage: ThrottlerStorageRedisService;

  constructor(private redis: RedisService) {}

  async increment(key: string, ttl: number, limit: number, blockDuration: number, name: string): Promise<Record> {
    try {
      const client = this.redis.getReadyClient();
      this.storage ??= new ThrottlerStorageRedisService(client);
      return await this.storage.increment(key, ttl, limit, blockDuration, name);
    } catch (error) {
      this.logger.warn(`Rate limit not applied: ${(error as Error).message}`);
      return { totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 };
    }
  }
}
