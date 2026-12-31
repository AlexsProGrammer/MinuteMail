import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { RedisService } from '../redis/redis.service';

const WINDOW_SECONDS = 15 * 60;
const PER_ACCOUNT = 10;
const PER_ADDRESS = 50;

/**
 * Limits failed logins. An attempt is counted before the password is checked, so
 * parallel attempts cannot exceed the limit, and taken back if it succeeds.
 */
@Injectable()
export class LoginLimiter {
  private readonly logger = new Logger(LoginLimiter.name);
  /** Used while Redis is down. */
  private readonly memory = new Map<string, { count: number; expiresAt: number }>();

  constructor(private redis: RedisService) {}

  private keys(email: string, address: string) {
    const account = createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
    return { account: `login:account:${address}:${account}`, address: `login:address:${address}` };
  }

  async attempt(email: string, address: string) {
    const keys = this.keys(email, address);
    // A refused attempt on one account does not count against the address.
    if ((await this.add(keys.account, 1)) > PER_ACCOUNT || (await this.add(keys.address, 1)) > PER_ADDRESS) {
      throw new HttpException('Too many failed logins. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  async succeeded(email: string, address: string) {
    const keys = this.keys(email, address);
    await this.add(keys.account, -1);
    await this.add(keys.address, -1);
  }

  private async add(key: string, amount: number): Promise<number> {
    try {
      const results = await this.redis
        .getReadyClient()
        .multi()
        // Creates the key with its lifetime if it does not exist yet.
        .set(key, 0, 'EX', WINDOW_SECONDS, 'NX')
        .incrby(key, amount)
        .exec();
      return results[1][1] as number;
    } catch (error) {
      this.logger.warn(`Counting logins in memory: ${(error as Error).message}`);
      return this.addInMemory(key, amount);
    }
  }

  private addInMemory(key: string, amount: number): number {
    const now = Date.now();
    if (this.memory.size > 10_000) {
      for (const [k, entry] of this.memory) if (entry.expiresAt <= now) this.memory.delete(k);
    }
    let entry = this.memory.get(key);
    if (!entry || entry.expiresAt <= now) {
      entry = { count: 0, expiresAt: now + WINDOW_SECONDS * 1000 };
      this.memory.set(key, entry);
    }
    entry.count += amount;
    return entry.count;
  }
}
