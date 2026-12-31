import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private redisClient: Redis;
  private readonly logger = new Logger(RedisService.name);

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    const host = this.configService.get<string>('REDIS_HOST');
    const port = this.configService.get<number>('REDIS_PORT');

    this.redisClient = new Redis({
      host,
      port,
      password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
      lazyConnect: true,
    });

    this.redisClient.on('error', (err) => {
      this.logger.error('Redis connection error', err);
    });

    // The API starts without Redis; ioredis keeps trying to connect.
    await this.redisClient.connect().catch(() => {});
  }

  async onModuleDestroy() {
    // QUIT waits for a connection, which would hang the shutdown if Redis is down.
    if (this.redisClient.status === 'ready') {
      await this.redisClient.quit();
    } else {
      this.redisClient.disconnect();
    }
  }

  getClient(): Redis {
    return this.redisClient;
  }

  /** Throws while disconnected, instead of queueing commands until Redis is back. */
  getReadyClient(): Redis {
    if (this.redisClient.status !== 'ready') throw new Error('Redis is not connected');
    return this.redisClient;
  }
}
