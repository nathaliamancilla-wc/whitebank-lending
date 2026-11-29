import type { StaffRole } from '../users/staff-role';
import type { CaseStatus } from './case-status';
import type { CaseBookingParts } from './case-booking.view';
import type { ReferralView } from './case-referral.view';
import type { DecisionView, EarlierDecisionView } from './decision.view';

/** One history entry as the API returns it (case-lifecycle spec). */
export interface CaseHistoryView {
  action: string;
  fromStatus: CaseStatus | null;
  toStatus: CaseStatus;
  actor: { id: string; displayName: string; role: StaffRole };
  occurredAt: string;
  requestId: string;
}

/**
 * A case as `GET /cases/:id` and `POST /cases` return it (case-lifecycle
 * "View a case with its history"). Money in integer centavos (ADR-001 R1);
 * dates as ISO strings, `birthDate` as `YYYY-MM-DD`.
 */
export interface CaseView extends CaseBookingParts {
  id: string;
  reference: string;
  status: CaseStatus;
  productCode: string;
  productConfigVersion: string;
  applicant: { id: string; fullName: string; birthDate: string };
  amountCentavos: number;
  tenorMonths: number;
  declaredMonthlyIncomeCentavos: number;
  createdBy: { id: string; displayName: string };
  createdAt: string;
  updatedAt: string;
  /** Oldest first. */
  history: CaseHistoryView[];
  /** The latest decision, or null while the case is undecided. */
  decision: DecisionView | null;
  /** Decisions superseded by deciding the case again (X3), oldest first; empty for most cases. */
  earlierDecisions: EarlierDecisionView[];
  /** The referral review, or null unless the decision referred the case (referral-approval spec). */
  referral: ReferralView | null;
}

/** One row of `GET /cases` ("My applications"). */
export interface CaseListItemView {
  id: string;
  reference: string;
  status: CaseStatus;
  applicantName: string;
  amountCentavos: number;
  tenorMonths: number;
  createdAt: string;
}

/** `PL-` plus the case number zero-padded to at least six digits (design D3). Never truncates. */
export function formatCaseReference(caseNumber: string | number): string {
  return `PL-${String(caseNumber).padStart(6, '0')}`;
}
