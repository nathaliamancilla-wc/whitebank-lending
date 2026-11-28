import { DataSource, DataSourceOptions } from 'typeorm';
import { Applicant } from '../applicants/applicant.entity';
import { CaseHistoryEntry } from '../cases/case-history-entry.entity';
import { LoanCase } from '../cases/loan-case.entity';
import { DecisionRecord } from '../decision/decision-record.entity';
import { StaffUser } from '../users/staff-user.entity';
import { MIGRATIONS } from './migrations';

/** Entities mapped by TypeORM. Each module adds its entity here. */
export const ENTITIES: Function[] = [StaffUser, Applicant, LoanCase, CaseHistoryEntry, DecisionRecord];

/**
 * Shared TypeORM options. The schema changes only through migrations
 * (`synchronize: false`), so the database always matches the migration files.
 */
export function dataSourceOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities: ENTITIES,
    migrations: MIGRATIONS,
    synchronize: false,
    migrationsRun: false,
    logging: false,
  };
}

export function createDataSource(url: string): DataSource {
  return new DataSource(dataSourceOptions(url));
}
