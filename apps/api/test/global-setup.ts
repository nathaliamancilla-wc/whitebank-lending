import { Client } from 'pg';
import { migrate } from '../src/database/cli';
import { loadEnvFiles } from '../src/database/load-env';
import { TEST_ENV_DEFAULTS } from './test-env';

const START_HINT = 'start PostgreSQL: docker compose up -d';

/** Creates the test database if it is missing (e.g. an old Docker volume). */
async function ensureDatabase(url: string): Promise<void> {
  const target = new URL(url);
  const name = decodeURIComponent(target.pathname.replace(/^\//, ''));
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error(`Unexpected test database name "${name}".`);

  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  try {
    await client.connect();
  } catch (err) {
    const code = (err as { code?: string }).code ?? 'error';
    throw new Error(`Cannot reach PostgreSQL at ${target.hostname}:${target.port || 5432} (${code}). ${START_HINT}`);
  }
  try {
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (found.rowCount === 0) await client.query(`CREATE DATABASE "${name}"`);
  } finally {
    await client.end();
  }
}

/**
 * Runs once before the e2e suites: test environment, test database, migrations.
 * Fails fast with a clear message when PostgreSQL is not running.
 */
export default async function globalSetup(): Promise<void> {
  process.env.NODE_ENV = 'test';
  process.env.COOKIE_SECURE = 'false';
  loadEnvFiles();
  for (const [key, value] of Object.entries(TEST_ENV_DEFAULTS)) {
    process.env[key] ??= value;
  }

  const url = process.env.DATABASE_URL_TEST as string;
  await ensureDatabase(url);
  await migrate(url);
}
