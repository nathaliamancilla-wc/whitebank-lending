import { INestApplication, Logger, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { setupApiDocs } from '../src/app.setup';
import { IS_PUBLIC_KEY } from '../src/common/auth/public.decorator';
import { ROLES_KEY } from '../src/common/auth/roles.decorator';
import { StaffUser } from '../src/users/staff-user.entity';
import { openTestDataSource, resetTestDatabase } from './db';
import { createTestApp, DEMO_PASSWORD, decodeClaims, expectProblem, sessionCookie, signIn } from './helpers';
import { ok, readCase } from './booking';
import { approveReferral, declineReferral, pendingApproval, recommend, AS_REQUESTED, referredJoel } from './referrals';
import { TestOnlyController, TestOnlyModule } from './test-only.module';

/*
 * Every `describe` gets a fresh app (fresh limiter). Sessions are signed in
 * once per describe and reused, so no username nears the 5/min sign-in limit.
 */

const ROLE_NOT_ALLOWED = 'Your role does not allow this action.';
const QUEUES = ['/queues/referrals', '/queues/approvals', '/queues/bookings'];

let db: DataSource;

beforeAll(async () => {
  await resetTestDatabase();
  db = await openTestDataSource();
});

afterAll(async () => {
  await db.destroy();
});

function useApp(options: Parameters<typeof createTestApp>[0] = {}): () => INestApplication {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp(options);
  });
  afterAll(async () => {
    await app.close();
  });
  return () => app;
}

async function cookieFor(app: INestApplication, username: string): Promise<string> {
  const res = await signIn(app, username);
  if (res.status !== 200) throw new Error(`sign-in as ${username} failed: ${res.status}`);
  return sessionCookie(res) as string;
}

/** Captures what the app writes at warn level (the refusal log lines). */
function captureWarnings(): () => string[] {
  let spy: jest.SpyInstance;
  beforeEach(() => {
    spy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => spy.mockRestore());
  return () => spy.mock.calls.map((args) => args.map(String).join(' '));
}

describe('sessions and roles', () => {
  const app = useApp();
  const warnings = captureWarnings();
  const cookies: Record<string, string> = {};

  beforeAll(async () => {
    for (const username of ['paolo.tan', 'rina.aquino', 'marco.bautista']) {
      cookies[username] = await cookieFor(app(), username);
    }
  });

  const get = (path: string, username?: string) => {
    const req = request(app().getHttpServer()).get(path);
    return username ? req.set('Cookie', cookies[username]) : req;
  };

  it('R6: protected route without a session is refused', async () => {
    const caseId = '0f0e0d0c-0b0a-4908-8706-050403020100';
    for (const path of [...QUEUES, '/auth/me', '/applicants', '/cases', `/cases/${caseId}`, '/simulators', '/audit-log']) expectProblem(await get(path), 401);
    expectProblem(await request(app().getHttpServer()).post(`/cases/${caseId}/decision`), 401);
    for (const action of [
      'referral/recommendation',
      'referral/approval',
      'referral/decline',
      'offer/acceptance',
      'offer/decline',
      'booking',
      'booking/approval',
      'booking/rejection',
      'booking/retry',
      'disbursement/retry',
    ]) {
      expectProblem(await request(app().getHttpServer()).post(`/cases/${caseId}/${action}`).send({}), 401);
    }
    expectProblem(await request(app().getHttpServer()).put('/simulators/bureau').send({ fault: 'outage' }), 401);
    const submit = await request(app().getHttpServer())
      .post('/cases')
      .set('Idempotency-Key', 'no-session-0001')
      .send({ applicantId: caseId, amountCentavos: 15_000_000, tenorMonths: 24, declaredMonthlyIncomeCentavos: 8_500_000 });
    expectProblem(submit, 401);
  });

  it('R6: public routes stay open', async () => {
    const server = app().getHttpServer();
    await request(server).get('/health').expect(200);
    await signIn(app(), 'jose.santos').expect(200);
    await request(server).post('/auth/sign-out').send({}).expect(204);
  });

  it('R4: loan officer cannot open the approvals queue', async () => {
    const res = await get('/queues/approvals', 'paolo.tan');
    expectProblem(res, 403);
    expect(res.body.detail).toBe(ROLE_NOT_ALLOWED);
  });

  it('R4: approver cannot open the bookings queue', async () => {
    const res = await get('/queues/bookings', 'rina.aquino');
    expectProblem(res, 403);
    expect(res.body.detail).toBe(ROLE_NOT_ALLOWED);
  });

  it('R4: loan operations cannot open the referrals queue', async () => {
    const res = await get('/queues/referrals', 'marco.bautista');
    expectProblem(res, 403);
    expect(res.body.detail).toBe(ROLE_NOT_ALLOWED);
  });

  it('R6: role sent by the client is not trusted', async () => {
    expectProblem(await get('/queues/approvals', 'paolo.tan').set('x-role', 'APPROVER'), 403);
    expectProblem(await get('/queues/approvals?role=APPROVER', 'paolo.tan'), 403);
  });

  it('R1: loan officer opens the referrals queue', async () => {
    expect((await get('/queues/referrals', 'paolo.tan').expect(200)).body).toEqual({ items: [], count: 0 });
  });

  it('R1: approver opens the approvals queue', async () => {
    expect((await get('/queues/approvals', 'rina.aquino').expect(200)).body).toEqual({ items: [], count: 0 });
  });

  it('R1: loan operations opens the bookings queue', async () => {
    expect((await get('/queues/bookings', 'marco.bautista').expect(200)).body).toEqual({ items: [], count: 0 });
  });

  it('R6: refused request is traceable', async () => {
    const paoloId = decodeClaims(cookies['paolo.tan']).sub;
    const res = await get('/queues/approvals?name=Paolo%20Tan&token=abc123', 'paolo.tan');
    expectProblem(res, 403);

    const line = warnings().find((l) => l.includes(res.body.requestId));
    expect(line).toBeDefined();
    expect(line).toContain('GET');
    expect(line).toContain('/queues/approvals');
    expect(line).toContain(`user=${paoloId}`);
    const token = cookies['paolo.tan'].split('=')[1];
    for (const text of ['?', 'Paolo', 'abc123', token, DEMO_PASSWORD(), 'wb_session']) {
      expect(line).not.toContain(text);
    }
  });

  it('R6: failed sign-in log omits the submitted username', async () => {
    const res = await signIn(app(), 'paolo.tan', 'wrong-password-xyz');
    expectProblem(res, 401);
    const line = warnings().find((l) => l.includes(res.body.requestId));
    expect(line).toBeDefined();
    expect(line).toContain('/auth/sign-in');
    expect(line).not.toContain('paolo.tan');
    expect(line).not.toContain('wrong-password-xyz');
  });
});

describe('removed user on a queue', () => {
  const app = useApp();

  afterAll(async () => {
    await resetTestDatabase();
  });

  it('R1: session of a removed user is refused', async () => {
    const cookie = await cookieFor(app(), 'andrea.lim');
    await request(app().getHttpServer()).get('/queues/referrals').set('Cookie', cookie).expect(200);
    await db.getRepository(StaffUser).delete({ username: 'andrea.lim' });
    expectProblem(await request(app().getHttpServer()).get('/queues/referrals').set('Cookie', cookie), 401);
  });
});

describe('changed role on a queue', () => {
  const app = useApp();

  afterAll(async () => {
    await resetTestDatabase();
  });

  it('R1: a changed role takes effect at once', async () => {
    // Complements the /auth/me check in auth.e2e-spec.ts: here the role decides
    // access, so a guard that trusted the token's role claim would fail.
    const cookie = await cookieFor(app(), 'marco.bautista');
    await request(app().getHttpServer()).get('/queues/bookings').set('Cookie', cookie).expect(200);
    await db.getRepository(StaffUser).update({ username: 'marco.bautista' }, { role: 'APPROVER' });

    await request(app().getHttpServer()).get('/queues/approvals').set('Cookie', cookie).expect(200);
    expectProblem(await request(app().getHttpServer()).get('/queues/bookings').set('Cookie', cookie), 403);
  });
});

describe('general request limit', () => {
  const app = useApp();

  it("R6: one user cannot use up another user's request limit", async () => {
    const server = app().getHttpServer();
    const paolo = await cookieFor(app(), 'paolo.tan');
    for (let i = 1; i <= 100; i++) {
      const res = await request(server).get('/queues/referrals').set('Cookie', paolo);
      if (res.status !== 200) throw new Error(`request ${i} got ${res.status}`);
    }
    expectProblem(await request(server).get('/queues/referrals').set('Cookie', paolo), 429);

    const andrea = await cookieFor(app(), 'andrea.lim');
    await request(server).get('/queues/referrals').set('Cookie', andrea).expect(200);
  });
});

describe('rate limit exemptions', () => {
  const app = useApp();

  it('R6: health check and sign-out are never rate limited', async () => {
    const server = app().getHttpServer();
    for (let i = 1; i <= 150; i++) {
      const res = await request(server).get('/health');
      if (res.status !== 200) throw new Error(`health ${i} got ${res.status}`);
    }
    for (let i = 1; i <= 150; i++) {
      const res = await request(server).post('/auth/sign-out').send({});
      if (res.status !== 204) throw new Error(`sign-out ${i} got ${res.status}`);
    }
  });
});

describe('API docs', () => {
  it('R6: API docs are off unless enabled for local development', async () => {
    const off = await createTestApp({ beforeInit: (a) => expect(setupApiDocs(a, {})).toBe(false) });
    try {
      await request(off.getHttpServer()).get('/docs').expect(404);
      await request(off.getHttpServer()).get('/docs-json').expect(404);
    } finally {
      await off.close();
    }

    // Proves the check can fail: with the flag on, the same paths answer.
    const on = await createTestApp({
      beforeInit: (a) => expect(setupApiDocs(a, { ENABLE_API_DOCS: 'true' })).toBe(true),
    });
    try {
      await request(on.getHttpServer()).get('/docs').expect(200);
      await request(on.getHttpServer()).get('/docs-json').expect(200);
    } finally {
      await on.close();
    }
  });
});

describe('route inventory', () => {
  const app = useApp({ imports: [DiscoveryModule] });

  it('R6: every registered route is public or declares roles', () => {
    const discovery = app().get(DiscoveryService);
    const scanner = app().get(MetadataScanner);
    const reflector = app().get(Reflector);

    const routes: { route: string; ok: boolean }[] = [];
    const controllers = discovery.getControllers().map((w) => w.metatype as new (...args: never[]) => unknown);
    expect(controllers).not.toContain(TestOnlyController);

    for (const controller of controllers) {
      const base = String(Reflect.getMetadata(PATH_METADATA, controller) ?? '').replace(/^\/|\/$/g, '');
      for (const name of scanner.getAllMethodNames(controller.prototype)) {
        const handler = (controller.prototype as Record<string, unknown>)[name] as () => unknown;
        const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
        if (path === undefined) continue; // not a route handler
        const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number];
        const full = ['', base, String(path).replace(/^\/|\/$/g, '')].filter((p, i) => i === 0 || p).join('/');

        const isPublic = reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [handler, controller]) === true;
        const roles = reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, [handler, controller]);
        routes.push({ route: `${method} ${full}`, ok: isPublic || (Array.isArray(roles) && roles.length > 0) });
      }
    }

    // The fifteen known routes are found, so an empty discovery cannot pass.
    expect(routes.map((r) => r.route)).toEqual(
      expect.arrayContaining([
        'GET /health',
        'POST /auth/sign-in',
        'POST /auth/sign-out',
        'GET /auth/me',
        'GET /queues/referrals',
        'GET /queues/approvals',
        'GET /queues/bookings',
        'GET /applicants',
        'POST /cases',
        'GET /cases',
        'GET /cases/:id',
        'POST /cases/:id/decision',
        'GET /simulators',
        'PUT /simulators/:name',
        'GET /audit-log',
      ]),
    );
    expect(routes.filter((r) => !r.ok).map((r) => r.route)).toEqual([]);
  });
});

describe('route without declared roles', () => {
  const app = useApp({ imports: [TestOnlyModule] });

  it('R6: route without declared roles refuses everyone', async () => {
    for (const username of ['paolo.tan', 'rina.aquino', 'marco.bautista']) {
      const cookie = await cookieFor(app(), username);
      const res = await request(app().getHttpServer()).get('/test-only/no-roles').set('Cookie', cookie);
      expectProblem(res, 403);
      expect(res.body.reached).toBeUndefined();
    }
  });
});

describe('throttled sign-in log', () => {
  const app = useApp();
  const warnings = captureWarnings();

  it('R6: throttled sign-in is logged', async () => {
    for (let i = 0; i < 5; i++) await signIn(app(), 'ella.reyes', `wrong-${i}`).expect(401);
    const res = await signIn(app(), 'ella.reyes', 'wrong-5');
    expectProblem(res, 429);

    const line = warnings().find((l) => l.includes(res.body.requestId));
    expect(line).toBeDefined();
    expect(line).toContain('429');
    expect(line).toContain('/auth/sign-in');
    expect(line).not.toContain('ella.reyes');
  });
});

describe('approver visibility (add-referral-approval)', () => {
  const app = useApp();

  it('R4: approvers see a case once it awaits approval, not before', async () => {
    const [paolo, rina, jose] = await Promise.all(['paolo.tan', 'rina.aquino', 'jose.santos'].map((u) => cookieFor(app(), u)));
    const id = await referredJoel(app(), paolo);
    for (const cookie of [rina, jose]) {
      const res = await readCase(app(), cookie, id);
      expectProblem(res, 404);
      expect(res.body.detail).toBe('Case not found.');
    }
    ok(await recommend(app(), paolo, id, AS_REQUESTED));
    for (const cookie of [rina, jose]) expect(ok(await readCase(app(), cookie, id)).status).toBe('PENDING_APPROVAL');
  });

  it('R4: an approver keeps sight of the cases they decided', async () => {
    const [paolo, rina, jose] = await Promise.all(['paolo.tan', 'rina.aquino', 'jose.santos'].map((u) => cookieFor(app(), u)));
    const approved = await pendingApproval(app(), paolo, referredJoel(app(), paolo));
    const declined = await pendingApproval(app(), paolo, referredJoel(app(), paolo));
    ok(await approveReferral(app(), rina, approved));
    ok(await declineReferral(app(), rina, declined, 'Not this time'));
    for (const id of [approved, declined]) {
      expect(ok(await readCase(app(), rina, id)).id).toBe(id);
      const res = await readCase(app(), jose, id);
      expectProblem(res, 404);
      expect(res.body.detail).toBe('Case not found.');
    }
  });
});
