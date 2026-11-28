import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { createDataSource } from './data-source';
import { databaseUrl } from './database-url';
import { loadEnvFiles } from './load-env';
import { seedApplicants, seedStaffUsers } from './seed/seed';

const logger = new Logger('Database');

async function withDataSource<T>(url: string, fn: (ds: DataSource) => Promise<T>): Promise<T> {
  const ds = await createDataSource(url).initialize();
  try {
    return await fn(ds);
  } finally {
    await ds.destroy();
  }
}

/** Applies every pending migration. Returns how many ran. */
export function migrate(url: string): Promise<number> {
  return withDataSource(url, async (ds) => (await ds.runMigrations({ transaction: 'each' })).length);
}

/** Reverts the most recently applied migration. */
export function revertLast(url: string): Promise<void> {
  return withDataSource(url, (ds) => ds.undoLastMigration({ transaction: 'each' }));
}

/** Seeds the staff users and the applicants. Refuses to run without DEMO_PASSWORD. */
export function seed(url: string, demoPassword: string | undefined): Promise<void> {
  return withDataSource(url, async (ds) => {
    await seedStaffUsers(ds, demoPassword);
    await seedApplicants(ds);
  });
}

/** Drops every table and type, then migrates and seeds. Development and test databases only. */
export async function reset(url: string, demoPassword: string | undefined): Promise<void> {
  if (!demoPassword) throw new Error('DEMO_PASSWORD is not set; refusing to reset. Copy .env.example to .env.');
  await withDataSource(url, (ds) => ds.dropDatabase());
  await migrate(url);
  await seed(url, demoPassword);
}

async function main(command: string | undefined): Promise<void> {
  loadEnvFiles();
  const url = databaseUrl();
  switch (command) {
    case 'migrate': {
      const count = await migrate(url);
      logger.log(count === 0 ? 'No pending migrations.' : `Applied ${count} migration(s).`);
      return;
    }
    case 'revert':
      await revertLast(url);
      logger.log('Reverted the last migration.');
      return;
    case 'seed':
      await seed(url, process.env.DEMO_PASSWORD);
      logger.log('Seeded staff users and applicants.');
      return;
    case 'reset':
      await reset(url, process.env.DEMO_PASSWORD);
      logger.log('Database dropped, migrated and seeded.');
      return;
    default:
      throw new Error(`Unknown command "${command ?? ''}". Use: migrate | revert | seed | reset`);
  }
}

if (require.main === module) {
  main(process.argv[2]).catch((err: unknown) => {
    // Message only: a connection error can include the connection string.
    logger.error(err instanceof Error ? err.message.replace(/postgres(ql)?:\/\/\S+/g, '<database url>') : String(err));
    process.exit(1);
  });
}
