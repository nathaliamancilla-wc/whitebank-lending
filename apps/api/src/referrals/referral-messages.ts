import type { ApprovalBlock } from './approval-rule';
import { ABOVE_AUTHORITY_DETAIL, DECLINE_RECOMMENDED_DETAIL, GRADE_NOT_ALLOWED_DETAIL, NO_APPROVABLE_GRADE_DETAIL } from './override-reasons';

/** The problem-details detail for each approval block (design D4). */
export const BLOCK_DETAIL: Record<ApprovalBlock, string> = {
  DECLINE_RECOMMENDED: DECLINE_RECOMMENDED_DETAIL,
  NO_APPROVABLE_GRADE: NO_APPROVABLE_GRADE_DETAIL,
  ABOVE_AUTHORITY: ABOVE_AUTHORITY_DETAIL,
  GRADE_NOT_ALLOWED: GRADE_NOT_ALLOWED_DETAIL,
};
