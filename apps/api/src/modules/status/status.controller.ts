import { Public } from '../../common/public.decorator';
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

const TIMEOUT_MS = 2000;

// A database that is down can leave a query waiting instead of failing.
async function check(probe: () => Promise<unknown>): Promise<'ok' | 'issue'> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timeout')), TIMEOUT_MS);
  });

  try {
    await Promise.race([probe(), timeout]);
    return 'ok';
  } catch {
    return 'issue';
  } finally {
    clearTimeout(timer);
  }
}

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
