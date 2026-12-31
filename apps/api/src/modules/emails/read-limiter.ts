import { HttpException, HttpStatus } from '@nestjs/common';

/** How many originals one user may have in memory at a time. */
const AT_ONCE = 2;
const MAX_WAITING = 20;

/** Lets further reads of a user wait until an earlier one is done. */
export class ReadLimiter {
  private readonly users = new Map<string, { active: number; waiting: (() => void)[] }>();

  /** Resolves with the function that gives the place back. Call it once the data is gone. */
  async acquire(userId: string): Promise<() => void> {
    const state = this.users.get(userId) ?? { active: 0, waiting: [] };
    this.users.set(userId, state);
    if (state.active < AT_ONCE) state.active++;
    else {
      if (state.waiting.length >= MAX_WAITING) {
        throw new HttpException('Too many downloads at once. Try again shortly.', HttpStatus.TOO_MANY_REQUESTS);
      }
      // The place is handed over, "active" stays the same.
      await new Promise<void>((resolve) => state.waiting.push(resolve));
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const next = state.waiting.shift();
      if (next) next();
      else if (--state.active === 0) this.users.delete(userId);
    };
  }
}
