import { DataSource, DataSourceOptions } from 'typeorm';
import { Applicant } from '../applicants/applicant.entity';
import { BookingAttempt } from '../booking/booking-attempt.entity';
import { BookingCheck } from '../booking/booking-check.entity';
import { BookingPreparation } from '../booking/booking-preparation.entity';
import { Disbursement } from '../booking/disbursement.entity';
import { LoanAccount } from '../booking/loan-account.entity';
import { LoanScheduleRow } from '../booking/loan-schedule-row.entity';
import { CaseHistoryEntry } from '../cases/case-history-entry.entity';
import { LoanCase } from '../cases/loan-case.entity';
import { DecisionRecord } from '../decision/decision-record.entity';
import { OfferAcceptance } from '../offers/offer-acceptance.entity';
import { StaffUser } from '../users/staff-user.entity';
import { MIGRATIONS } from './migrations';
import { Recommendation } from '../referrals/recommendation.entity';
import { ReferralDecision } from '../referrals/referral-decision.entity';

/** Entities mapped by TypeORM. Each module adds its entity here. */
export const ENTITIES: Function[] = [
  StaffUser,
  Applicant,
  LoanCase,
  CaseHistoryEntry,
  DecisionRecord,
  OfferAcceptance,
  BookingPreparation,
  BookingCheck,
  LoanAccount,
  LoanScheduleRow,
  Disbursement,
  BookingAttempt,
  Recommendation,
  ReferralDecision,
];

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
