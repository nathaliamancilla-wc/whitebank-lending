/** One session lifetime for both the cookie Max-Age and the token `exp` (A-13). */
export const SESSION_TTL_SECONDS = 3600;

/** Name of the HttpOnly session cookie. */
export const SESSION_COOKIE = 'wb_session';

export const SESSION_SECRET_MIN_LENGTH = 32;

export interface AuthConfig {
  sessionSecret: string;
  /** True unless COOKIE_SECURE is exactly "false" (fails closed). */
  cookieSecure: boolean;
}

/** Injection token for the validated AuthConfig. */
export const AUTH_CONFIG = Symbol('AUTH_CONFIG');

/**
 * Validates the auth settings. Throws (so the app refuses to start) when the
 * session secret is missing or shorter than 32 characters.
 */
export function buildAuthConfig(env: { SESSION_SECRET?: string; COOKIE_SECURE?: string }): AuthConfig {
  const secret = env.SESSION_SECRET;
  if (!secret || secret.length < SESSION_SECRET_MIN_LENGTH) {
    throw new Error(`SESSION_SECRET must be set and at least ${SESSION_SECRET_MIN_LENGTH} characters long.`);
  }
  return { sessionSecret: secret, cookieSecure: env.COOKIE_SECURE !== 'false' };
}
