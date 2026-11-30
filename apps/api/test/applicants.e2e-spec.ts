import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ageOn } from './cases';
import { resetTestDatabase } from './db';
import { cookieFor, createTestApp, expectProblem } from './helpers';

describe('applicants (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    await resetTestDatabase();
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('A1: loan officer sees the seeded applicants', async () => {
    const res = await request(app.getHttpServer()).get('/applicants').set('Cookie', await cookieFor(app, 'paolo.tan'));
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(9); // nine since add-audit-log-and-alerts (A-83)
    const items = res.body.items as { id: string; fullName: string; birthDate: string }[];
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(['birthDate', 'fullName', 'id']);
      expect(item.birthDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    const ages = Object.fromEntries(items.map((a) => [a.fullName, ageOn(a.birthDate, '2026-12-01')]));
    expect(ages).toEqual({
      'Maria Santos': 34,
      'Joel Reyes': 27,
      'Ramon Cruz': 41,
      'Lito Garcia': 67,
      'Bea Flores': 30,
      'Nico Ramos': 38,
      'Kyla Mendoza': 19,
      'Paul Villanueva': 20,
      'Ana Dizon': 21,
    });
  });

  it('R4: other roles cannot list applicants', async () => {
    for (const username of ['rina.aquino', 'marco.bautista']) {
      const res = await request(app.getHttpServer()).get('/applicants').set('Cookie', await cookieFor(app, username));
      expectProblem(res, 403);
      expect(res.body.detail).toBe('Your role does not allow this action.');
    }
  });
});
