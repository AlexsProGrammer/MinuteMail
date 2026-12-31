import { Public } from '../../common/public.decorator';
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { check } from './check';

@Public()
@Controller('status')
export class StatusController {
  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
  ) {}

  @Get()
  async getStatus() {
    const [database, redis] = await Promise.all([
      check(() => this.prisma.$queryRaw`SELECT 1`),
      check(() => this.redis.getClient().ping()),
    ]);
    const healthy = database === 'ok' && redis === 'ok';

    const body = {
      status: healthy ? 'ok' : 'issue',
      timestamp: new Date().toISOString(),
      database,
      redis,
    };

    if (!healthy) throw new ServiceUnavailableException(body);
    return body;
  }
}
