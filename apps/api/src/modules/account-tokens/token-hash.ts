import { createHash, randomBytes } from 'crypto';

// Also used by the command line scripts, so it needs no framework.
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function createToken() {
  const token = randomBytes(32).toString('hex');
  return { token, tokenHash: hashToken(token) };
}

const HOUR = 60 * 60 * 1000;
export const TOKEN_LIFETIME_MS = {
  verify_email: 24 * HOUR,
  change_email: 24 * HOUR,
  reset_password: HOUR,
};
