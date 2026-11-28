import { describe, expect, it } from 'vitest';
import { approvalBlockFor, approvalBlockNote } from './cases';

// The same cases as the API's approval-rule.spec.ts (add-referral-approval task 1.2): the console mirrors the rule only to hide a button.
const RINA = { authorityCentavos: 100_000_000, allowedGrades: ['A', 'B', 'C'] };
const JOSE = { authorityCentavos: 20_000_000, allowedGrades: ['A', 'B', 'C'] };
const asRequested = (amountCentavos: number) => ({ kind: 'APPROVE_AS_REQUESTED' as const, amountCentavos });

describe('approval rule mirror', () => {
  it('V3: an approver can approve within authority and grades', () => {
    expect(approvalBlockFor(RINA, asRequested(40_000_000), 'B')).toBeNull();
    expect(approvalBlockFor(JOSE, asRequested(20_000_000), 'C')).toBeNull();
    expect(approvalBlockFor(JOSE, { kind: 'COUNTER_OFFER', amountCentavos: 12_000_000 }, 'C')).toBeNull();
  });

  it("V4: above the approver's authority the approval is blocked", () => {
    expect(approvalBlockFor(JOSE, asRequested(40_000_000), 'B')).toBe('ABOVE_AUTHORITY');
    expect(approvalBlockFor(JOSE, asRequested(20_000_100), 'A')).toBe('ABOVE_AUTHORITY');
    expect(approvalBlockFor({ authorityCentavos: null, allowedGrades: ['A', 'B', 'C'] }, asRequested(2_000_000), 'A')).toBe('ABOVE_AUTHORITY');
    expect(approvalBlockNote('ABOVE_AUTHORITY', 20_000_000)).toContain('₱200,000.00');
  });

  it("V4: a grade outside the approver's grades is blocked", () => {
    expect(approvalBlockFor({ authorityCentavos: 100_000_000, allowedGrades: ['A', 'B'] }, asRequested(2_000_000), 'C')).toBe('GRADE_NOT_ALLOWED');
    expect(approvalBlockFor({ authorityCentavos: 100_000_000, allowedGrades: null }, asRequested(2_000_000), 'A')).toBe('GRADE_NOT_ALLOWED');
  });

  it('V3: a decline recommendation cannot be approved', () => {
    expect(approvalBlockFor(RINA, { kind: 'DECLINE', amountCentavos: null }, 'A')).toBe('DECLINE_RECOMMENDED');
    expect(approvalBlockFor(JOSE, { kind: 'DECLINE', amountCentavos: null }, null)).toBe('DECLINE_RECOMMENDED');
  });

  it('V3: an ungraded case cannot be approved', () => {
    for (const grade of [null, 'D', 'E']) expect(approvalBlockFor(RINA, asRequested(2_000_000), grade)).toBe('NO_APPROVABLE_GRADE');
  });
});
