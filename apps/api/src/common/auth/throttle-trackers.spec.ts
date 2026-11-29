import type { ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from '../../auth/auth.config';
import { SessionService } from '../../auth/session.service';
import { globalThrottleTracker, signInThrottleTracker } from './throttle-trackers';

const ctx = {} as ExecutionContext;
const IP = '203.0.113.7';

describe('signInThrottleTracker', () => {
  const keyFor = (body: unknown) =>
    signInThrottleTracker({ body, ip: IP, headers: { 'x-forwarded-for': '198.51.100.9' } }, ctx) as string;

  it('throttle key normalizes the username', () => {
    const key = keyFor({ username: 'paolo.tan' });
    expect(keyFor({ username: ' paolo.tan' })).toBe(key);
    expect(keyFor({ username: 'Paolo.Tan  ' })).toBe(key);
    expect(key).toContain('paolo.tan');

    // Missing body, missing username or a non-string username: a key, never a throw.
    for (const body of [undefined, {}, { username: 42 }, { username: null }, { username: ['paolo.tan'] }]) {
      expect(() => keyFor(body)).not.toThrow();
      expect(typeof keyFor(body)).toBe('string');
    }
    expect(keyFor({ username: 42 })).toBe(keyFor(undefined));

    // The client address is never part of the key.
    for (const body of [{ username: 'paolo.tan' }, undefined]) {
      expect(keyFor(body)).not.toContain(IP);
      expect(keyFor(body)).not.toContain('198.51.100.9');
    }
  });

  it('gives different staff different keys', () => {
    expect(keyFor({ username: 'paolo.tan' })).not.toBe(keyFor({ username: 'andrea.lim' }));
  });
});

describe('globalThrottleTracker', () => {
  // A fixed signing key for this unit test only; real keys come from SESSION_SECRET.
  const SECRET = 'unit-test-session-secret-0123456789abcdef'; // nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_secret
  const sessions = new SessionService({ sessionSecret: SECRET, cookieSecure: true });
  const tracker = globalThrottleTracker(sessions);
  const userId = '0b5c3c1e-8a59-4a8e-9a43-3f1f6f1d2a10';
  const withCookie = (token?: string) => tracker({ ip: IP, cookies: token ? { [SESSION_COOKIE]: token } : {} }, ctx);

  it('global throttle key is per signed-in user', async () => {
    expect(await withCookie(sessions.issue({ id: userId, role: 'LOAN_OFFICER' }))).toBe(`user:${userId}`);

    expect(await withCookie(undefined)).toBe('anon');
    expect(await tracker({ ip: IP }, ctx)).toBe('anon');

    const iat = Math.floor(Date.now() / 1000) - SESSION_TTL_SECONDS - 60;
    const expired = new JwtService({ secret: SECRET }).sign({ sub: userId, iat, exp: iat + SESSION_TTL_SECONDS });
    expect(await withCookie(expired)).toBe('anon');

    const tampered = new SessionService({ sessionSecret: 'another-secret-of-at-least-32-characters!', cookieSecure: true })
      .issue({ id: userId, role: 'LOAN_OFFICER' });
    expect(await withCookie(tampered)).toBe('anon');
  });
});
