import { type INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { approve, setFault, signedCase, withTimeout } from './booking';
import { staffUser } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';

/** Simulator controls (simulated-providers spec, A-26). */

beforeAll(async () => {
  await resetTestDatabase();
});

describe('simulator controls', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  const modes = async (cookie: string) => {
    const res = await request(app.getHttpServer()).get('/simulators').set('Cookie', cookie).expect(200);
    return Object.fromEntries((res.body.items as { name: string; fault: string }[]).map((i) => [i.name, i.fault]));
  };

  it('X1: a user switches the bureau to outage and back', async () => {
    const marco = await cookieFor(app, 'marco.bautista');
    const marcoId = (await openTestDataSource().then(async (ds) => {
      try {
        return await staffUser(ds, 'marco.bautista');
      } finally {
        await ds.destroy();
      }
    })).id;
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    try {
      expect(await modes(marco)).toEqual({ bureau: 'none', 'kyc-aml': 'none', core: 'none', 'e-signature': 'none', disbursement: 'none' });
      const set = await request(app.getHttpServer()).put('/simulators/bureau').set('Cookie', marco).send({ fault: 'outage' });
      expect(set.status).toBe(200);
      expect(set.body).toEqual({ name: 'bureau', label: 'Credit bureau', fault: 'outage', simulated: true });
      expect(await modes(marco)).toEqual({ bureau: 'outage', 'kyc-aml': 'none', core: 'none', 'e-signature': 'none', disbursement: 'none' });
      const back = await request(app.getHttpServer()).put('/simulators/bureau').set('Cookie', marco).send({ fault: 'none' });
      expect(back.status).toBe(200);
      expect(back.body.fault).toBe('none');
      const line = log.mock.calls.map((c) => c.map(String).join(' ')).find((l) => l.includes('simulator bureau fault=outage'));
      expect(line).toContain(`user=${marcoId}`);
      expect(line).not.toMatch(/Marco|Bautista/);
    } finally {
      log.mockRestore();
    }
  });

  it('X2: a user switches the disbursement service to timeout', async () => {
    const ella = await cookieFor(app, 'ella.reyes');
    const disb = await request(app.getHttpServer()).put('/simulators/disbursement').set('Cookie', ella).send({ fault: 'timeout' });
    expect(disb.status).toBe(200);
    expect(disb.body).toEqual({ name: 'disbursement', label: 'Disbursement', fault: 'timeout', simulated: true });
    const esign = await request(app.getHttpServer()).put('/simulators/e-signature').set('Cookie', ella).send({ fault: 'outage' });
    expect(esign.status).toBe(200);
    expect(esign.body).toEqual({ name: 'e-signature', label: 'E-signature', fault: 'outage', simulated: true });
    expect(await modes(ella)).toEqual({ bureau: 'none', 'kyc-aml': 'none', core: 'none', 'e-signature': 'outage', disbursement: 'timeout' });
    for (const name of ['disbursement', 'e-signature']) {
      await request(app.getHttpServer()).put(`/simulators/${name}`).set('Cookie', ella).send({ fault: 'none' }).expect(200);
    }
  });

  it('X1: invalid simulator settings are refused', async () => {
    const rina = await cookieFor(app, 'rina.aquino');
    const unknown = await request(app.getHttpServer()).put('/simulators/weather').set('Cookie', rina).send({ fault: 'outage' });
    expectProblem(unknown, 404);
    expect(unknown.body.detail).toBe('Simulator not found.');
    const badMode = await request(app.getHttpServer()).put('/simulators/bureau').set('Cookie', rina).send({ fault: 'slow' });
    expectProblem(badMode, 400);
    expect(badMode.body.errors).toEqual([{ field: 'fault', messages: ['Choose one of: none, outage, timeout, malformed.'] }]);
    const form = await request(app.getHttpServer()).put('/simulators/bureau').set('Cookie', rina).type('form').send({ fault: 'outage' });
    expectProblem(form, 415);
    expectProblem(await request(app.getHttpServer()).get('/simulators'), 401);
    expect(await modes(rina)).toEqual({ bureau: 'none', 'kyc-aml': 'none', core: 'none', 'e-signature': 'none', disbursement: 'none' });
  });

  it('X1: modes start as none on a fresh API', async () => {
    const paolo = await cookieFor(app, 'paolo.tan');
    await request(app.getHttpServer()).put('/simulators/core').set('Cookie', paolo).send({ fault: 'outage' }).expect(200);
    expect((await modes(paolo)).core).toBe('outage');
    const fresh = await createTestApp();
    try {
      const res = await request(fresh.getHttpServer()).get('/simulators').set('Cookie', await cookieFor(fresh, 'andrea.lim')).expect(200);
      expect((res.body.items as { fault: string }[]).map((i) => i.fault)).toEqual(['none', 'none', 'none', 'none', 'none']);
    } finally {
      await fresh.close();
    }
    await request(app.getHttpServer()).put('/simulators/core').set('Cookie', paolo).send({ fault: 'none' }).expect(200);
  });
});

describe('a stuck core with the default timeout', () => {
  withTimeout(undefined);
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('X2: a stuck core cannot hang a booking', async () => {
    const [paolo, marco, ella] = await Promise.all(['paolo.tan', 'marco.bautista', 'ella.reyes'].map((u) => cookieFor(app, u)));
    const id = await signedCase(app, paolo, { maker: marco }); // decided and prepared before the core is stuck
    await setFault(app, ella, 'core', 'timeout');
    const started = Date.now();
    const res = await approve(app, ella, id);
    const elapsed = Date.now() - started;
    await setFault(app, ella, 'core', 'none');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('BOOKING_FAILED');
    expect(elapsed).toBeGreaterThanOrEqual(2900);
    expect(elapsed).toBeLessThan(5000);
  }, 15_000);
});
