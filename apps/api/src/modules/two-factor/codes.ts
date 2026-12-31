import { createHash, randomInt } from 'crypto';
import { Secret, TOTP } from 'otpauth';

const PERIOD = 30;
export const RECOVERY_CODE_COUNT = 10;
// Without the characters that look alike.
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

const totp = (secret: string, label?: string) =>
  new TOTP({ issuer: 'MinuteMail', label, secret: Secret.fromBase32(secret), digits: 6, period: PERIOD });

export const newSecret = () => new Secret({ size: 20 }).base32;

/** The address that authenticator apps read from the QR code. */
export const otpUri = (secret: string, email: string) => totp(secret, email).toString();

export const isTotpCode = (code: string) => /^\d{6}$/.test(code);

/**
 * The time step of a valid code, or null. The steps before and after the current
 * one count too, for clocks that are a little off.
 */
export function totpStep(secret: string, code: string, now = Date.now()): number | null {
  if (!isTotpCode(code)) return null;
  const delta = totp(secret).validate({ token: code, timestamp: now, window: 1 });
  return delta === null ? null : Math.floor(now / 1000 / PERIOD) + delta;
}

/** 16 characters, about 79 bits, in groups of four. */
export function newRecoveryCode(): string {
  const chars = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return chars.match(/.{4}/g).join('-');
}

/** Ignores case, dashes and spaces, as typed from paper. */
export const hashRecoveryCode = (code: string) =>
  createHash('sha256').update(code.toLowerCase().replace(/[^a-z0-9]/g, '')).digest('hex');
