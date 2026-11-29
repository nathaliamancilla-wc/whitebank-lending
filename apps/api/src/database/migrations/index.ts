import { CreateStaffUser1795842000000 } from './1795842000000-CreateStaffUser';
import { CreateApplicantAndCase1795928400000 } from './1795928400000-CreateApplicantAndCase';
import { CreateDecisionRecord1796014800000 } from './1796014800000-CreateDecisionRecord';
import { CreateBooking1796101200000 } from './1796101200000-CreateBooking';
import { CreateReferralReview1796187600000 } from './1796187600000-CreateReferralReview';
import { TieReferralDecisionTerms1796274000000 } from './1796274000000-TieReferralDecisionTerms';
import { AddTestAdminRole1796360400000 } from './1796360400000-AddTestAdminRole';
import { AddReferralDeclineReasonCode1796446800000 } from './1796446800000-AddReferralDeclineReasonCode';

/**
 * Every migration, in order. Listed explicitly (not globbed) so the same list
 * works from TypeScript (tests, ts-node) and from compiled JavaScript.
 * Never edit a migration that has been applied; add a new one.
 */
export const MIGRATIONS: Function[] = [
  CreateStaffUser1795842000000,
  CreateApplicantAndCase1795928400000,
  CreateDecisionRecord1796014800000,
  CreateBooking1796101200000,
  CreateReferralReview1796187600000,
  TieReferralDecisionTerms1796274000000,
  AddTestAdminRole1796360400000,
  AddReferralDeclineReasonCode1796446800000,
];
