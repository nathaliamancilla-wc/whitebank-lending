import type { DataSource } from 'typeorm';
import { compare } from 'bcryptjs';
import { isUUID } from 'class-validator';
import { Applicant } from '../src/applicants/applicant.entity';
import { seedApplicants, seedStaffUsers } from '../src/database/seed/seed';
import { StaffUser } from '../src/users/staff-user.entity';
import { ageOn } from './cases';
import { openTestDataSource, resetTestDatabase } from './db';

describe('seed (e2e)', () => {
  let ds: DataSource;

  beforeAll(async () => {
    await resetTestDatabase();
    ds = await openTestDataSource();
  });

  afterAll(async () => {
    await ds.destroy();
  });

  it('seed is idempotent and matches docs/domain.md §2', async () => {
    const repo = ds.getRepository(StaffUser);
    const idsBefore = (await repo.find()).map((u) => [u.username, u.id]);

    // resetTestDatabase already seeded once; seed twice more.
    await seedStaffUsers(ds, process.env.DEMO_PASSWORD);
    await seedStaffUsers(ds, process.env.DEMO_PASSWORD);

    const users = await repo.find({ order: { username: 'ASC' } });
    expect(users).toHaveLength(7); // six staff users and the testing account (A-65)
    expect(users.map((u) => [u.username, u.id])).toEqual(expect.arrayContaining(idsBefore));
    expect(users.map(({ username, displayName, role, authorityCentavos, allowedGrades }) => ({
      username,
      displayName,
      role,
      authorityCentavos,
      allowedGrades,
    }))).toEqual([
      { username: 'andrea.lim', displayName: 'Andrea Lim', role: 'LOAN_OFFICER', authorityCentavos: null, allowedGrades: null },
      { username: 'ella.reyes', displayName: 'Ella Reyes', role: 'LOAN_OPERATIONS', authorityCentavos: null, allowedGrades: null },
      { username: 'jose.santos', displayName: 'Jose Santos', role: 'APPROVER', authorityCentavos: 20_000_000, allowedGrades: ['A', 'B', 'C'] },
      { username: 'marco.bautista', displayName: 'Marco Bautista', role: 'LOAN_OPERATIONS', authorityCentavos: null, allowedGrades: null },
      { username: 'paolo.tan', displayName: 'Paolo Tan', role: 'LOAN_OFFICER', authorityCentavos: null, allowedGrades: null },
      { username: 'rina.aquino', displayName: 'Rina Aquino', role: 'APPROVER', authorityCentavos: 100_000_000, allowedGrades: ['A', 'B', 'C'] },
      { username: 'test.admin', displayName: 'Test Admin', role: 'TEST_ADMIN', authorityCentavos: null, allowedGrades: null },
    ]);
    // Authority comes back as a number, not the string pg returns for BIGINT.
    expect(typeof users.find((u) => u.username === 'rina.aquino')?.authorityCentavos).toBe('number');
    // Stored as a bcrypt hash of the demo password, never the password itself.
    for (const u of users) {
      expect(u.passwordHash.startsWith('$2')).toBe(true);
      expect(u.passwordHash).not.toBe(process.env.DEMO_PASSWORD);
    }
    expect(await compare(process.env.DEMO_PASSWORD as string, users[0].passwordHash)).toBe(true);
  });

  it('A1: applicant seed is idempotent and matches docs/domain.md §4', async () => {
    // resetTestDatabase already seeded once; seed twice more.
    await seedApplicants(ds);
    await seedApplicants(ds);

    const applicants = await ds.getRepository(Applicant).find();
    expect(applicants).toHaveLength(9); // nine since add-audit-log-and-alerts (A-83)
    const byName = new Map(applicants.map((a) => [a.fullName, a]));
    const expectedAges: [string, number][] = [
      ['Maria Santos', 34],
      ['Joel Reyes', 27],
      ['Ramon Cruz', 41],
      ['Lito Garcia', 67],
      ['Bea Flores', 30],
      ['Nico Ramos', 38],
      ['Kyla Mendoza', 19],
      ['Paul Villanueva', 20],
      ['Ana Dizon', 21],
    ];
    for (const [name, age] of expectedAges) {
      const applicant = byName.get(name);
      expect(applicant).toBeDefined();
      expect(ageOn(applicant!.birthDate, '2026-12-01')).toBe(age);
      expect(isUUID(applicant!.id, '4')).toBe(true);
    }
  });

  it('seed refuses to run when DEMO_PASSWORD is unset', async () => {
    await expect(seedStaffUsers(ds, undefined)).rejects.toThrow('DEMO_PASSWORD is not set');
    await expect(seedStaffUsers(ds, '')).rejects.toThrow('DEMO_PASSWORD is not set');
  });
});
