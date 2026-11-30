import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from './proxy';

const at = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, { headers: cookie ? { cookie } : {} });

describe('proxy', () => {
  it('R1: signed-out visitor is sent to sign-in', () => {
    const res = proxy(at('/queues/approvals'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost:3000/sign-in');

    // The matcher runs the proxy on console pages...
    for (const url of ['/', '/queues/referrals', '/queues/approvals', '/queues/bookings']) {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    }
    // ...but never on sign-in, the API proxy, Next internals or static files.
    for (const url of ['/sign-in', '/sign-in?expired=1', '/api/auth/sign-in', '/api/queues/approvals', '/_next/static/x.js', '/favicon.ico', '/icon.svg', '/apple-icon.png']) {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
    }
  });

  it('lets a request with a session cookie through (the API still checks it)', () => {
    const res = proxy(at('/queues/approvals', 'wb_session=abc'));
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });
});
