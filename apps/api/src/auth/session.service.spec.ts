import { createHmac } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { SESSION_TTL_SECONDS } from './auth.config';
import { SessionService } from './session.service';

// A fixed signing key for this unit test only; real keys come from SESSION_SECRET.
const SECRET = 'unit-test-session-secret-0123456789abcdef'; // nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_secret
const USER = { id: '0b5c3c1e-8a59-4a8e-9a43-3f1f6f1d2a10', role: 'LOAN_OFFICER' as const };

describe('SessionService', () => {
  const sessions = new SessionService({ sessionSecret: SECRET, cookieSecure: true });
  const raw = new JwtService({ secret: SECRET });

  it('issues a token that verifies and lasts SESSION_TTL_SECONDS', async () => {
    const claims = await sessions.verify(sessions.issue(USER));
    expect(claims).toMatchObject({ sub: USER.id, role: 'LOAN_OFFICER' });
    expect(claims!.exp - claims!.iat).toBe(SESSION_TTL_SECONDS);
  });

  it('R1: expired session is refused', async () => {
    const iat = Math.floor(Date.now() / 1000) - SESSION_TTL_SECONDS - 60;
    const expired = raw.sign({ sub: USER.id, role: USER.role, iat, exp: iat + SESSION_TTL_SECONDS }, { algorithm: 'HS256' });
    expect(await sessions.verify(expired)).toBeNull();
  });

  it('R1: session without an expiry is refused', async () => {
    // Correctly signed, no `exp`: jsonwebtoken skips the expiry check entirely, so only our check refuses it.
    const noExp = raw.sign({ sub: USER.id, role: USER.role }, { algorithm: 'HS256' });
    expect(JSON.parse(Buffer.from(noExp.split('.')[1], 'base64url').toString()).exp).toBeUndefined();
    expect(await sessions.verify(noExp)).toBeNull();

    // `exp` as a string, built by hand because jsonwebtoken.sign refuses a non-number exp.
    // jsonwebtoken.verify already refuses it; kept as a regression guard.
    expect(await sessions.verify(handSignedToken({ sub: USER.id, role: USER.role, exp: '9999999999' }))).toBeNull();
  });

  it('R1: tampered session is refused', async () => {
    const [header, payload, signature] = sessions.issue(USER).split('.');
    const altered = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), role: 'APPROVER' }),
    ).toString('base64url');
    expect(await sessions.verify(`${header}.${altered}.${signature}`)).toBeNull();

    const flipped = signature.slice(0, -2) + (signature.endsWith('AA') ? 'BB' : 'AA');
    expect(await sessions.verify(`${header}.${payload}.${flipped}`)).toBeNull();

    const otherSecret = new SessionService({ sessionSecret: 'another-secret-of-at-least-32-characters!', cookieSecure: true });
    expect(await sessions.verify(otherSecret.issue(USER))).toBeNull();
  });

  it('refuses tokens signed with another algorithm or none (HS256 pin)', async () => {
    expect(await sessions.verify(raw.sign({ sub: USER.id, role: USER.role }, { algorithm: 'HS512' }))).toBeNull();
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: USER.id, role: USER.role }),
    ).toString('base64url')}.`;
    expect(await sessions.verify(none)).toBeNull();
  });

  it('returns null for missing or non-string tokens without throwing', async () => {
    for (const t of [undefined, null, '', 42, {}, 'not-a-jwt']) {
      expect(await sessions.verify(t)).toBeNull();
    }
  });
});

/** An HS256 JWT signed with SECRET over any payload, bypassing jsonwebtoken's claim checks. */
function handSignedToken(payload: Record<string, unknown>): string {
  const enc = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const body = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}`;
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`;
}
