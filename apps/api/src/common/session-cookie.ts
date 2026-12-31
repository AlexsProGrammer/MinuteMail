import { CookieOptions } from 'express';

/** Name and attributes of the session cookie, which depend on the address of the app. */
export function sessionCookie(clientUrl: string): { name: string; options: CookieOptions } {
  const secure = new URL(clientUrl).protocol === 'https:';
  return {
    // Browsers accept the __Host- prefix only for Secure cookies.
    name: secure ? '__Host-mm_session' : 'mm_session',
    options: { httpOnly: true, sameSite: 'lax', path: '/', secure },
  };
}
