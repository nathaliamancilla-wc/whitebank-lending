import { DataSource } from 'typeorm';
import { reset } from '../src/database/cli';
import { createDataSource } from '../src/database/data-source';

/** The e2e database URL. Global setup has already set it (CI, .env or test default). */
export function testDatabaseUrl(): string {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error('DATABASE_URL_TEST is not set; the e2e global setup should have set it.');
  return url;
}

/** Drops, migrates and seeds the test database (each suite starts from this). */
export function resetTestDatabase(): Promise<void> {
  return reset(testDatabaseUrl(), process.env.DEMO_PASSWORD);
}

/** A direct connection to the test database, for setting up and inspecting state. */
export function openTestDataSource(): Promise<DataSource> {
  return createDataSource(testDatabaseUrl()).initialize();
}
