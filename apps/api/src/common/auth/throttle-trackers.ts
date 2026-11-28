import type { ThrottlerGetTrackerFunction } from '@nestjs/throttler';
import { SESSION_COOKIE } from '../../auth/auth.config';
import { normalizeUsername } from '../../auth/normalize-username';
import type { SessionService } from '../../auth/session.service';

/**
 * General limit tracker (design D5, A-17). The ThrottlerGuard runs before the
 * SessionGuard, so it verifies the cookie itself, with the same secret and
 * HS256 pin: a valid session counts as `user:<id>`, anything else as `anon`.
 * The client IP is never used: behind the console's proxy it can be spoofed.
 */
export function globalThrottleTracker(sessions: SessionService): ThrottlerGetTrackerFunction {
  return async (req) => {
    const claims = await sessions.verify((req.cookies as Record<string, unknown> | undefined)?.[SESSION_COOKIE]);
    return claims ? `user:${claims.sub}` : 'anon';
  };
}

/**
 * Sign-in limit tracker (design D5, A-14): keyed on the normalized username
 * only, so variants share one limit, different staff never share one, and no
 * forwarded address can reset it. Guards run before validation, so the body
 * may be missing or malformed; that never throws.
 */
export const signInThrottleTracker: ThrottlerGetTrackerFunction = (req) => {
  const body = req.body as Record<string, unknown> | undefined;
  return `sign-in:${normalizeUsername(body?.username)}`;
};
