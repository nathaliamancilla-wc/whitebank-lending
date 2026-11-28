import type { CookieOptions } from 'express';
import { type AuthConfig, SESSION_TTL_SECONDS } from './auth.config';

/** Session cookie attributes (design D4): HttpOnly, SameSite=Lax, Path=/, Secure unless COOKIE_SECURE=false. */
export function sessionCookieOptions(config: AuthConfig): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', path: '/', secure: config.cookieSecure };
}

/** Same attributes plus Max-Age = SESSION_TTL_SECONDS, the token's own lifetime. */
export function newSessionCookieOptions(config: AuthConfig): CookieOptions {
  return { ...sessionCookieOptions(config), maxAge: SESSION_TTL_SECONDS * 1000 };
}
