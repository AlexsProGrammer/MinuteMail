/** How far the clock of this device is behind the server's. */
let offset = 0;

export function setServerTime(serverTime: string) {
  offset = new Date(serverTime).getTime() - Date.now();
}

/** The server's time, which decides when an address expires. */
export const now = () => Date.now() + offset;

export const isExpired = (expiresAt: string) => new Date(expiresAt).getTime() <= now();

/** A rough duration, such as "23 h" or "40 min". */
export const roughly = (ms: number) =>
  ms >= 3_600_000 ? `${Math.floor(ms / 3_600_000)} h` : `${Math.max(1, Math.ceil(ms / 60_000))} min`;

export type ExpiryLevel = 'red' | 'amber' | 'neutral';

/** How urgent the end of an address is, the same in the table and the inbox. */
export const expiryLevel = (remaining: number): ExpiryLevel =>
  remaining < 5 * 60_000 ? 'red' : remaining < 15 * 60_000 ? 'amber' : 'neutral';
