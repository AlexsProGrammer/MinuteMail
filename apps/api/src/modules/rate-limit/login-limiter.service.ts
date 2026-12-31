import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { RedisService } from '../redis/redis.service';

const WINDOW_SECONDS = 15 * 60;
const PER_ACCOUNT = 10;
const PER_ADDRESS = 50;
// Wrong second factors of one account, whatever the address. Whoever knows the
// password can start as many preliminary sessions as they like.
const CODES_PER_ACCOUNT = 10;
const CODE_WINDOW_SECONDS = 60 * 60;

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
      throw new HttpException({ code: 'too_many_logins' }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  async succeeded(email: string, address: string) {
    const keys = this.keys(email, address);
    await this.add(keys.account, -1);
    await this.add(keys.address, -1);
  }

  /** Counted before the code is checked, like a login. */
  async attemptCode(userId: string) {
    if ((await this.add(`login:code:${userId}`, 1, CODE_WINDOW_SECONDS)) > CODES_PER_ACCOUNT) {
      throw new HttpException({ code: 'too_many_codes' }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  async codeSucceeded(userId: string) {
    await this.add(`login:code:${userId}`, -1, CODE_WINDOW_SECONDS);
  }

  private async add(key: string, amount: number, window = WINDOW_SECONDS): Promise<number> {
    try {
      const results = await this.redis
        .getReadyClient()
        .multi()
        // Creates the key with its lifetime if it does not exist yet.
        .set(key, 0, 'EX', window, 'NX')
        .incrby(key, amount)
        .exec();
      return results[1][1] as number;
    } catch (error) {
      this.logger.warn(`Counting logins in memory: ${(error as Error).message}`);
      return this.addInMemory(key, amount, window);
    }
  }

  private addInMemory(key: string, amount: number, window: number): number {
    const now = Date.now();
    if (this.memory.size > 10_000) {
      for (const [k, entry] of this.memory) if (entry.expiresAt <= now) this.memory.delete(k);
    }
    let entry = this.memory.get(key);
    if (!entry || entry.expiresAt <= now) {
      entry = { count: 0, expiresAt: now + window * 1000 };
      this.memory.set(key, entry);
    }
    entry.count += amount;
    return entry.count;
  }
}
