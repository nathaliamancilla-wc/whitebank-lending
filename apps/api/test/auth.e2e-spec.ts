import { type INestApplication, Logger } from '@nestjs/common';
import request, { type Response } from 'supertest';
import type { DataSource } from 'typeorm';
import { buildAuthConfig } from '../src/auth/auth.config';
import { StaffUser } from '../src/users/staff-user.entity';
import { openTestDataSource, resetTestDatabase } from './db';
import {
  createTestApp,
  decodeClaims,
  DEMO_PASSWORD,
  expectProblem,
  expiredSessionCookie,
  noExpirySessionCookie,
  stringExpirySessionCookie,
  sessionCookie,
  setCookies,
  signIn,
  tamperedSessionCookie,
} from './helpers';

/*
 * Throttle budget: every `describe` gets a fresh app (fresh limiter), and no
 * username signs in more than 4 times within one `describe` (limit is 5/min).
 * andrea.lim is used only by the "removed user" describe.
 */

const WRONG_CREDENTIALS = 'Username or password is incorrect.';
const JSON_ONLY = 'This endpoint accepts JSON only. Send the request with Content-Type: application/json.';

let db: DataSource;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
});

afterAll(async () => {
  await db.destroy();
});

function useApp(): () => INestApplication {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  return () => app;
}

async function userId(username: string): Promise<string> {
  return (await db.getRepository(StaffUser).findOneByOrFail({ username })).id;
}

describe('seeded users', () => {
  const app = useApp();

  it('R1: every seeded user can sign in with their role', async () => {
    const expected = [
      ['paolo.tan', 'LOAN_OFFICER', null, null],
      ['andrea.lim', 'LOAN_OFFICER', null, null],
      ['rina.aquino', 'APPROVER', 100000000, ['A', 'B', 'C']],
      ['jose.santos', 'APPROVER', 20000000, ['A', 'B', 'C']],
      ['marco.bautista', 'LOAN_OPERATIONS', null, null],
      ['ella.reyes', 'LOAN_OPERATIONS', null, null],
      ['test.admin', 'TEST_ADMIN', null, null],
    ] as const;
    for (const [username, role, authorityCentavos, allowedGrades] of expected) {
      const res = await signIn(app(), username).expect(200);
      expect(res.body).toMatchObject({ username, role, authorityCentavos, allowedGrades });
      expect(sessionCookie(res)).toBeDefined();
    }
  });
});

describe('sign-in', () => {
  const app = useApp();

  it('R1: valid credentials start a session', async () => {
    const res = await signIn(app(), 'paolo.tan').expect(200);
    expect(res.body).toMatchObject({ displayName: 'Paolo Tan', role: 'LOAN_OFFICER', landingQueue: 'referrals' });
    const cookie = setCookies(res).find((c) => c.startsWith('wb_session='));
    expect(cookie).toMatch(/; HttpOnly/i);
    expect(cookie).toMatch(/; SameSite=Lax/i);
    expect(cookie).toMatch(/; Path=\//);
    // The e2e environment sets COOKIE_SECURE=false (local http).
    expect(cookie).not.toMatch(/; Secure/i);

    // Fails closed: with COOKIE_SECURE unset, the cookie is Secure.
    const secureApp = await createTestApp({
      authConfig: buildAuthConfig({ SESSION_SECRET: process.env.SESSION_SECRET, COOKIE_SECURE: undefined }),
    });
    try {
      const secureRes = await signIn(secureApp, 'paolo.tan').expect(200);
      expect(setCookies(secureRes).find((c) => c.startsWith('wb_session='))).toMatch(/; Secure/i);
    } finally {
      await secureApp.close();
    }
  });

  it('R1: username is not case-sensitive', async () => {
    const res = await signIn(app(), 'Paolo.Tan').expect(200);
    expect(res.body.username).toBe('paolo.tan');
  });

  it('R1: wrong password is rejected without revealing which part was wrong', async () => {
    const res = await signIn(app(), 'paolo.tan', 'wrong-password');
    expectProblem(res, 401);
    expect(res.body.detail).toBe(WRONG_CREDENTIALS);
    expect(sessionCookie(res)).toBeUndefined();
  });

  it('R1: unknown username gets the same answer as a wrong password', async () => {
    const wrongPassword = await signIn(app(), 'jose.santos', 'wrong-password');
    const unknownUser = await signIn(app(), 'nobody', 'wrong-password');
    expectProblem(unknownUser, 401);
    expect(unknownUser.status).toBe(wrongPassword.status);
    expect(unknownUser.body.title).toBe(wrongPassword.body.title);
    expect(unknownUser.body.detail).toBe(wrongPassword.body.detail);
    expect(unknownUser.body.detail).toBe(WRONG_CREDENTIALS);
    expect(sessionCookie(unknownUser)).toBeUndefined();
  });

  it('R1: session lasts one hour', async () => {
    const res = await signIn(app(), 'ella.reyes').expect(200);
    const cookie = setCookies(res).find((c) => c.startsWith('wb_session='));
    expect(cookie).toMatch(/; Max-Age=3600(;|$)/);
    const claims = decodeClaims(sessionCookie(res) as string);
    expect(claims.exp - claims.iat).toBe(3600);
  });

  it('R1: current user returns identity and landing queue', async () => {
    const cookie = sessionCookie(await signIn(app(), 'rina.aquino').expect(200)) as string;
    const res = await request(app().getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(200);
    expect(res.body).toMatchObject({
      username: 'rina.aquino',
      displayName: 'Rina Aquino',
      role: 'APPROVER',
      allowedGrades: ['A', 'B', 'C'],
      landingQueue: 'approvals',
    });
    expect(res.body.authorityCentavos).toBe(100000000);
    expect(typeof res.body.authorityCentavos).toBe('number');
  });

  it('R1: the testing account has no landing queue', async () => {
    const cookie = sessionCookie(await signIn(app(), 'test.admin').expect(200)) as string;
    const res = await request(app().getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(200);
    expect(res.body).toMatchObject({ username: 'test.admin', displayName: 'Test Admin', role: 'TEST_ADMIN', authorityCentavos: null, landingQueue: null });
  });

  it('R1: passwords are never stored or returned in plain text', async () => {
    const stored = await db.getRepository(StaffUser).findOneByOrFail({ username: 'marco.bautista' });
    expect(stored.passwordHash.startsWith('$2')).toBe(true);
    expect(stored.passwordHash).not.toBe(DEMO_PASSWORD());

    const server = app().getHttpServer();
    const ok = await signIn(app(), 'marco.bautista').expect(200);
    const cookie = sessionCookie(ok) as string;
    const responses: Response[] = [
      ok,
      await signIn(app(), 'marco.bautista', 'wrong-password').expect(401),
      await request(server).get('/auth/me').set('Cookie', cookie).expect(200),
      await request(server).get('/auth/me').expect(401),
      await request(server).post('/auth/sign-out').send({}).expect(204),
    ];
    for (const res of responses) {
      const serialized = JSON.stringify(res.body) + res.text;
      expect(serialized).not.toContain(stored.passwordHash);
      expect(serialized).not.toContain(DEMO_PASSWORD());
      expect(serialized).not.toMatch(/passwordHash|password_hash/);
    }
  });
});

describe('sign-in validation', () => {
  const app = useApp();

  it('R1: incomplete sign-in request is rejected', async () => {
    const server = app().getHttpServer();
    const cases: [Record<string, unknown>, string][] = [
      [{ username: 'paolo.tan' }, 'password'],
      [{ username: 'paolo.tan', password: '' }, 'password'],
      [{ username: 'jose.santos', password: 'x'.repeat(73) }, 'password'],
      // 40 characters but 80 bytes: the limit is in bytes, not characters.
      [{ username: 'jose.santos', password: 'é'.repeat(40) }, 'password'],
      [{ username: 'u'.repeat(65), password: 'whatever' }, 'username'],
      [{ password: 'whatever' }, 'username'],
      [{ username: 12345, password: 'whatever' }, 'username'],
    ];
    for (const [body, field] of cases) {
      const res = await request(server).post('/auth/sign-in').send(body);
      expectProblem(res, 400);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toContain(field);
      expect(sessionCookie(res)).toBeUndefined();
    }
  });

  it('R1: identity fields in the sign-in body are rejected', async () => {
    const res = await request(app().getHttpServer())
      .post('/auth/sign-in')
      .send({ username: 'marco.bautista', password: DEMO_PASSWORD(), role: 'APPROVER' });
    expectProblem(res, 400);
    expect(sessionCookie(res)).toBeUndefined();
  });

  it('P4: invalid body returns field-level errors', async () => {
    const res = await request(app().getHttpServer()).post('/auth/sign-in').send({ username: 'rina.aquino' });
    expectProblem(res, 400);
    expect(res.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'password' })]));
  });

  it('P4: undeclared fields are rejected', async () => {
    const res = await request(app().getHttpServer())
      .post('/auth/sign-in')
      .send({ username: 'ella.reyes', password: DEMO_PASSWORD(), rememberMe: true });
    expectProblem(res, 400);
    expect(sessionCookie(res)).toBeUndefined();
  });
});

describe('sign-in and sign-out content type', () => {
  const app = useApp();

  it('R1: sign-in and sign-out reject non-JSON requests', async () => {
    const server = app().getHttpServer();
    const password = DEMO_PASSWORD();
    const nonJson = (path: string) => [
      request(server).post(path).type('form').send(`username=marco.bautista&password=${encodeURIComponent(password)}`),
      request(server).post(path).set('Content-Type', 'text/plain').send(`{"username":"marco.bautista"}`),
      request(server).post(path).field('username', 'marco.bautista').field('password', password), // multipart/form-data
      request(server).post(path), // no content type
    ];
    for (const path of ['/auth/sign-in', '/auth/sign-out']) {
      for (const pending of nonJson(path)) {
        const res = await pending;
        expectProblem(res, 415);
        expect(res.body.title).toBe('Unsupported content type');
        expect(res.body.detail).toBe(JSON_ONLY);
        expect(setCookies(res)).toEqual([]); // nothing set, nothing cleared
      }
    }

    // The same requests as JSON succeed.
    const ok = await signIn(app(), 'marco.bautista').expect(200);
    expect(sessionCookie(ok)).toBeDefined();
    const out = await request(server).post('/auth/sign-out').send({}).expect(204);
    expect(setCookies(out).some((c) => c.startsWith('wb_session=;'))).toBe(true);
  });

  it('P4: non-JSON body to a JSON-only endpoint gets 415', async () => {
    const res = await request(app().getHttpServer()).post('/auth/sign-in').type('form').send('username=a&password=b&role=X');
    expectProblem(res, 415);
    expect(res.body).toMatchObject({ title: 'Unsupported content type', detail: JSON_ONLY });
  });
});

describe('unreadable request bodies', () => {
  const app = useApp();
  const UNREADABLE = 'The request body could not be read. Send valid JSON.';
  let errorLog: jest.SpyInstance;

  beforeEach(() => {
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => errorLog.mockRestore());

  const postRaw = (body: string, contentType = 'application/json') =>
    request(app().getHttpServer()).post('/auth/sign-in').set('Content-Type', contentType).send(body);

  it('P4: malformed JSON gets a plain 400', async () => {
    for (const body of ['{"username":', 'null']) {
      const res = await postRaw(body);
      expectProblem(res, 400);
      expect(res.body.detail).toBe(UNREADABLE);
      for (const parserText of ['Unexpected', 'JSON input', 'is not valid JSON']) {
        expect(res.text).not.toContain(parserText);
      }
    }
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('P4: oversized body gets 413', async () => {
    const body = JSON.stringify({ username: 'paolo.tan', password: 'x'.repeat(102_400) });
    expect(Buffer.byteLength(body)).toBeGreaterThan(102_400);
    const res = await postRaw(body);
    expectProblem(res, 413);
    expect(res.body).toMatchObject({ title: 'Request too large', detail: 'The request body is too large.' });
    expect(sessionCookie(res)).toBeUndefined();
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('P4: unsupported body charset gets 415', async () => {
    const res = await postRaw('{}', 'application/json; charset=latin1');
    expectProblem(res, 415);
    expect(res.body.detail).toBe("The request body's character set or content encoding is not supported.");
    expect(errorLog).not.toHaveBeenCalled();
  });

  /**
   * A sign-in body nested `levels` deep in total (the body itself is level 1) through the undeclared field `extra`.
   * Built as a string, not with JSON.stringify on a nested object: that recursion overflows the stack at
   * 10,000 levels on Node 22, before the request is ever sent.
   */
  const nestedSignIn = (levels: number, username: string): string => {
    let extra = '{"end":true}';
    for (let level = 3; level <= levels; level++) extra = `{"extra":${extra}}`;
    return `{"username":${JSON.stringify(username)},"password":"wrong-password","extra":${extra}}`;
  };
  const TOO_DEEP = 'The request body is nested too deeply.';

  it('P4: deeply nested body gets a plain 400', async () => {
    const body = nestedSignIn(10_000, 'paolo.tan');
    expect(Buffer.byteLength(body)).toBeLessThan(102_400);
    const res = await postRaw(body);
    expectProblem(res, 400);
    expect(res.body.detail).toBe(TOO_DEEP);
    expect(sessionCookie(res)).toBeUndefined();
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('P4: a body at the nesting limit is validated as usual', async () => {
    // 32 levels: passes the depth check, then validation rejects the undeclared field.
    // (The only request in this describe that reaches the sign-in throttler.)
    const atLimit = await postRaw(nestedSignIn(32, 'jose.santos'));
    expectProblem(atLimit, 400);
    expect(atLimit.body.detail).not.toBe(TOO_DEEP);
    expect(atLimit.body.errors.map((e: { field: string }) => e.field)).toContain('extra');

    // 33 levels: refused by the depth check.
    const overLimit = await postRaw(nestedSignIn(33, 'jose.santos'));
    expectProblem(overLimit, 400);
    expect(overLimit.body.detail).toBe(TOO_DEEP);
    expect(overLimit.body.errors).toBeUndefined();
    expect(errorLog).not.toHaveBeenCalled();
  });

  const NUL_DETAIL = 'The request body must not contain null characters.';

  it('P4: null character in a body field gets a plain 400', async () => {
    // paolo.tan: 2 requests here (the 10,000-level one above never reaches the throttler).
    for (const username of ['paolo.tan\u0000', ' \u0000 ']) {
      const res = await postRaw(JSON.stringify({ username, password: 'wrong-password' }));
      expectProblem(res, 400);
      expect(res.body.detail).toBe(NUL_DETAIL);
      expect(sessionCookie(res)).toBeUndefined();
    }
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('P4: null character anywhere in the body is refused', async () => {
    // ella.reyes: 3 requests that could reach the throttler, so at most 3 even without the fix.
    const bodies = [
      { username: 'ella.reyes', password: 'wrong\u0000password' },
      { username: 'ella.reyes', password: 'wrong-password', 'ext\u0000ra': 1 },
      { username: 'ella.reyes', password: 'wrong-password', extra: { a: { b: ['x\u0000'] } } },
    ];
    for (const body of bodies) {
      const res = await postRaw(JSON.stringify(body));
      expectProblem(res, 400);
      expect(res.body.detail).toBe(NUL_DETAIL);
      expect(res.body.errors).toBeUndefined();
    }

    // Too deep and containing U+0000: the depth check runs first.
    const deep = JSON.parse(nestedSignIn(33, 'ella.reyes')) as Record<string, unknown>;
    let inner = deep.extra as Record<string, unknown>;
    while (typeof inner.extra === 'object') inner = inner.extra as Record<string, unknown>;
    inner.end = 'x\u0000';
    const both = await postRaw(JSON.stringify(deep));
    expectProblem(both, 400);
    expect(both.body.detail).toBe(TOO_DEEP);
    expect(errorLog).not.toHaveBeenCalled();
  });
});

describe('sign-in throttling: before credentials are checked', () => {
  const app = useApp();

  it('R1: repeated sign-in attempts are throttled before credentials are checked', async () => {
    for (let i = 0; i < 5; i++) await signIn(app(), 'paolo.tan', `wrong-${i}`).expect(401);
    const res = await signIn(app(), 'paolo.tan', DEMO_PASSWORD());
    expectProblem(res, 429);
    expect(res.body.title).toBe('Too many requests');
    expect(sessionCookie(res)).toBeUndefined();
  });
});

describe('sign-in throttling: username variants', () => {
  const app = useApp();

  it('R1: username variants share one sign-in limit', async () => {
    for (const variant of [' paolo.tan', 'Paolo.Tan', 'paolo.tan ', 'PAOLO.TAN', '  Paolo.tan  ']) {
      await signIn(app(), variant, 'wrong-password').expect(401);
    }
    expectProblem(await signIn(app(), 'paolo.tan'), 429);
  });
});

describe('sign-in throttling: forwarded address', () => {
  const app = useApp();

  it('R1: a forwarded address cannot reset the sign-in limit', async () => {
    const server = app().getHttpServer();
    for (let i = 1; i <= 5; i++) {
      await request(server)
        .post('/auth/sign-in')
        .set('X-Forwarded-For', `198.51.100.${i}`)
        .send({ username: 'paolo.tan', password: 'wrong-password' })
        .expect(401);
    }
    const res = await request(server)
      .post('/auth/sign-in')
      .set('X-Forwarded-For', '198.51.100.99')
      .send({ username: 'paolo.tan', password: DEMO_PASSWORD() });
    expectProblem(res, 429);
  });
});

describe('sign-in throttling: different users', () => {
  const app = useApp();

  it('R1: different users signing in from one browser are not throttled together', async () => {
    for (const username of ['paolo.tan', 'andrea.lim', 'rina.aquino', 'jose.santos', 'marco.bautista', 'ella.reyes']) {
      await signIn(app(), username).expect(200);
    }
  });
});

describe('sessions', () => {
  const app = useApp();

  it('R1: no session means not signed in', async () => {
    expectProblem(await request(app().getHttpServer()).get('/auth/me'), 401);
  });

  it('R1: expired session is refused', async () => {
    const cookie = expiredSessionCookie(await userId('paolo.tan'), 'LOAN_OFFICER');
    expectProblem(await request(app().getHttpServer()).get('/auth/me').set('Cookie', cookie), 401);
  });

  it('R1: session without an expiry is refused', async () => {
    const id = await userId('paolo.tan');
    for (const cookie of [noExpirySessionCookie(id, 'LOAN_OFFICER'), stringExpirySessionCookie(id, 'LOAN_OFFICER')]) {
      expectProblem(await request(app().getHttpServer()).get('/auth/me').set('Cookie', cookie), 401);
    }
  });

  it('R1: tampered session is refused', async () => {
    const cookie = sessionCookie(await signIn(app(), 'paolo.tan').expect(200)) as string;
    await request(app().getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(200);
    expectProblem(await request(app().getHttpServer()).get('/auth/me').set('Cookie', tamperedSessionCookie(cookie)), 401);
  });

  it('R1: sign-out clears the session', async () => {
    const agent = request.agent(app().getHttpServer()); // keeps cookies like a browser
    await agent.post('/auth/sign-in').send({ username: 'paolo.tan', password: DEMO_PASSWORD() }).expect(200);
    await agent.get('/auth/me').expect(200);
    const out = await agent.post('/auth/sign-out').send({}).expect(204);
    const cleared = setCookies(out).find((c) => c.startsWith('wb_session='));
    expect(cleared).toMatch(/^wb_session=;/);
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
    expectProblem(await agent.get('/auth/me'), 401);
  });

  it('R1: sign-out with an expired session still succeeds', async () => {
    const cookie = expiredSessionCookie(await userId('jose.santos'), 'APPROVER');
    const res = await request(app().getHttpServer()).post('/auth/sign-out').set('Cookie', cookie).send({}).expect(204);
    expect(setCookies(res).find((c) => c.startsWith('wb_session='))).toMatch(/^wb_session=;.*Expires=Thu, 01 Jan 1970/);
  });
});

describe('removed user', () => {
  const app = useApp();

  afterAll(async () => {
    await resetTestDatabase();
  });

  it('R1: session of a removed user is refused', async () => {
    const cookie = sessionCookie(await signIn(app(), 'andrea.lim').expect(200)) as string;
    await request(app().getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(200);
    await db.getRepository(StaffUser).delete({ username: 'andrea.lim' });
    expectProblem(await request(app().getHttpServer()).get('/auth/me').set('Cookie', cookie), 401);
  });
});

describe('changed role', () => {
  const app = useApp();

  afterAll(async () => {
    await resetTestDatabase();
  });

  it('R1: a changed role takes effect at once', async () => {
    const cookie = sessionCookie(await signIn(app(), 'marco.bautista').expect(200)) as string;
    expect(decodeClaims(cookie).role).toBe('LOAN_OPERATIONS');
    await db.getRepository(StaffUser).update({ username: 'marco.bautista' }, { role: 'APPROVER' });
    const res = await request(app().getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(200);
    expect(res.body).toMatchObject({ role: 'APPROVER', landingQueue: 'approvals' });
  });
});
