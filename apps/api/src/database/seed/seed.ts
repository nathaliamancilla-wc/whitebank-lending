import { hash } from 'bcryptjs';
import type { DataSource } from 'typeorm';
import { Applicant } from '../../applicants/applicant.entity';
import { StaffUser } from '../../users/staff-user.entity';
import { SEED_APPLICANTS } from './applicants';
import { SEED_STAFF_USERS } from './staff-users';

/** bcrypt cost factor (design D3). */
export const BCRYPT_COST = 12;

/**
 * Inserts or updates the six seeded staff users and the testing account
 * (A-65), matched by username, so it can run any number of times. Every user gets a bcrypt hash of the shared
 * demo password (A-16); the plain password is never stored.
 */
export async function seedStaffUsers(ds: DataSource, demoPassword: string | undefined): Promise<void> {
  if (!demoPassword) throw new Error('DEMO_PASSWORD is not set; refusing to seed. Copy .env.example to .env.');

  const rows = await Promise.all(
    SEED_STAFF_USERS.map(async (u) => ({ ...u, passwordHash: await hash(demoPassword, BCRYPT_COST) })),
  );
  await ds.getRepository(StaffUser).upsert(rows, { conflictPaths: ['username'] });
}

/** Inserts or updates the nine synthetic applicants, matched by their fixed IDs, so it can run any number of times. */
export async function seedApplicants(ds: DataSource): Promise<void> {
  await ds.getRepository(Applicant).upsert([...SEED_APPLICANTS], { conflictPaths: ['id'] });
}
