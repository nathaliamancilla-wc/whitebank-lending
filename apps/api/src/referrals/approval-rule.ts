import type { Grade } from '../decision/scorecard-v1';
import type { RecommendationKind } from './override-reasons';

/** Why an approver may not approve a recommended case (add-referral-approval design D4). */
export const APPROVAL_BLOCKS = ['DECLINE_RECOMMENDED', 'NO_APPROVABLE_GRADE', 'ABOVE_AUTHORITY', 'GRADE_NOT_ALLOWED'] as const;
export type ApprovalBlock = (typeof APPROVAL_BLOCKS)[number];

/** Grades that have an offer rate (docs/domain.md §3, A-45). */
export const APPROVABLE_GRADES: readonly Grade[] = ['A', 'B', 'C'];
export const isApprovableGrade = (g: Grade | null): boolean => g !== null && APPROVABLE_GRADES.includes(g);

/**
 * The one authority rule (ADR-002 R5, AC V3/V4, A-45, A-46). Checked in this
 * order; `null` means the approver may approve. The first two are conflicts
 * (409: nobody may approve), the last two refusals for this approver (403).
 * Missing authority or grades block, never allow.
 */
export function approvalBlock(
  approver: {
    authorityCentavos: number | null;
    allowedGrades: readonly string[] | null;
  },
  recommendation: { kind: RecommendationKind; amountCentavos: number | null },
  grade: Grade | null,
): ApprovalBlock | null {
  if (recommendation.kind === 'DECLINE') return 'DECLINE_RECOMMENDED';
  if (!isApprovableGrade(grade)) return 'NO_APPROVABLE_GRADE';
  if (approver.authorityCentavos === null || recommendation.amountCentavos === null || recommendation.amountCentavos > approver.authorityCentavos) {
    return 'ABOVE_AUTHORITY';
  }
  if (!approver.allowedGrades || !approver.allowedGrades.includes(grade as string)) return 'GRADE_NOT_ALLOWED';
  return null;
}

/** Whether a block is a conflict for everyone (409) rather than this approver's limit (403). */
export const isConflictBlock = (b: ApprovalBlock): boolean => b === 'DECLINE_RECOMMENDED' || b === 'NO_APPROVABLE_GRADE';
