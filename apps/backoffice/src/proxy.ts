import { type NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from './lib/session';

/**
 * Convenience redirect only (design D7): a visitor with no session cookie is
 * sent to sign-in. It cannot tell a valid cookie from an expired one; the API
 * is the real check and its 401 sends the user to sign-in with "expired".
 */
export function proxy(request: NextRequest): NextResponse {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL('/sign-in', request.url));
}

export const config = {
  // Everything except the sign-in page, the API proxy, Next internals and static files.
  matcher: ['/((?!sign-in|api/|_next/|.*\\..*).*)'],
};
