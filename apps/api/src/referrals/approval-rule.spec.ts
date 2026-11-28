import { approvalBlock, isConflictBlock } from './approval-rule';
import { BLOCK_DETAIL } from './referral-messages';
import { OVERRIDE_REASON_CODES, OVERRIDE_REASON_LABELS } from './override-reasons';

const RINA = { authorityCentavos: 100_000_000, allowedGrades: ['A', 'B', 'C'] };
const JOSE = { authorityCentavos: 20_000_000, allowedGrades: ['A', 'B', 'C'] };
const asRequested = (amountCentavos: number) => ({
  kind: 'APPROVE_AS_REQUESTED' as const,
  amountCentavos,
});

describe('approval rule', () => {
  it('V3: an approver can approve within authority and grades', () => {
    expect(approvalBlock(RINA, asRequested(40_000_000), 'B')).toBeNull();
    expect(approvalBlock(JOSE, asRequested(20_000_000), 'C')).toBeNull();
    expect(approvalBlock(JOSE, { kind: 'COUNTER_OFFER', amountCentavos: 12_000_000 }, 'C')).toBeNull();
  });

  it("V4: above the approver's authority the approval is blocked", () => {
    expect(approvalBlock(JOSE, asRequested(40_000_000), 'B')).toBe('ABOVE_AUTHORITY');
    expect(approvalBlock(JOSE, asRequested(20_000_100), 'A')).toBe('ABOVE_AUTHORITY');
    expect(approvalBlock({ authorityCentavos: null, allowedGrades: ['A', 'B', 'C'] }, asRequested(2_000_000), 'A')).toBe('ABOVE_AUTHORITY');
    expect(isConflictBlock('ABOVE_AUTHORITY')).toBe(false);
  });

  it("V4: a grade outside the approver's grades is blocked", () => {
    expect(approvalBlock({ authorityCentavos: 100_000_000, allowedGrades: ['A', 'B'] }, asRequested(2_000_000), 'C')).toBe('GRADE_NOT_ALLOWED');
    expect(approvalBlock({ authorityCentavos: 100_000_000, allowedGrades: null }, asRequested(2_000_000), 'A')).toBe('GRADE_NOT_ALLOWED');
    expect(BLOCK_DETAIL.GRADE_NOT_ALLOWED).toBe('This grade is outside the grades you may approve.');
    expect(isConflictBlock('GRADE_NOT_ALLOWED')).toBe(false);
  });

  it('V3: a decline recommendation cannot be approved', () => {
    // Checked before authority: even Rina, even within every limit.
    expect(approvalBlock(RINA, { kind: 'DECLINE', amountCentavos: null }, 'A')).toBe('DECLINE_RECOMMENDED');
    expect(approvalBlock(JOSE, { kind: 'DECLINE', amountCentavos: null }, null)).toBe('DECLINE_RECOMMENDED');
    expect(isConflictBlock('DECLINE_RECOMMENDED')).toBe(true);
  });

  it('V3: an ungraded case cannot be approved', () => {
    for (const grade of [null, 'D', 'E'] as const) expect(approvalBlock(RINA, asRequested(2_000_000), grade)).toBe('NO_APPROVABLE_GRADE');
    expect(isConflictBlock('NO_APPROVABLE_GRADE')).toBe(true);
  });

  it('V2: every override code has a distinct, non-empty label that is not the code', () => {
    const labels = OVERRIDE_REASON_CODES.map((c) => OVERRIDE_REASON_LABELS[c]);
    expect(OVERRIDE_REASON_CODES.sort()).toEqual(['INCOME_NOT_SUFFICIENT', 'OTHER', 'POLICY_EXCEPTION', 'THIN_FILE_REDUCE_EXPOSURE']);
    for (const c of OVERRIDE_REASON_CODES) {
      expect(OVERRIDE_REASON_LABELS[c].trim().length).toBeGreaterThan(0);
      expect(OVERRIDE_REASON_LABELS[c]).not.toBe(c);
    }
    expect(new Set(labels).size).toBe(labels.length);
  });
});
