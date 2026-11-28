import { CASE_STATUSES } from './case-status';
import { canViewCase, OPERATIONS_VISIBLE } from './case-visibility';

describe('case visibility', () => {
  const creator = '11111111-1111-4111-8111-111111111111';
  const loanCase = { createdBy: creator, status: 'SUBMITTED' as const };

  it('R4: operations see cases from Approved onward', () => {
    const marco = { id: '33333333-3333-4333-8333-333333333333', role: 'LOAN_OPERATIONS' as const };
    const visible = ['APPROVED', 'SIGNED', 'OFFER_DECLINED', 'PENDING_BOOKING_CHECK', 'BOOKED', 'BOOKING_FAILED', 'DISBURSED', 'DISBURSEMENT_FAILED'];
    expect([...OPERATIONS_VISIBLE].sort()).toEqual([...visible].sort());
    for (const status of CASE_STATUSES) {
      expect(canViewCase(marco, { createdBy: creator, status })).toBe(visible.includes(status));
    }
    // Approvers still see nothing until the referral-approval slice.
    for (const status of CASE_STATUSES) expect(canViewCase({ id: creator, role: 'APPROVER' }, { createdBy: creator, status })).toBe(false);
  });

  it('R4: only the creating officer can view a case in this slice', () => {
    expect(canViewCase({ id: creator, role: 'LOAN_OFFICER' }, loanCase)).toBe(true);
    expect(canViewCase({ id: '22222222-2222-4222-8222-222222222222', role: 'LOAN_OFFICER' }, loanCase)).toBe(false);
    // Even with a matching ID, other roles do not see a case in this slice.
    expect(canViewCase({ id: creator, role: 'APPROVER' }, loanCase)).toBe(false);
    expect(canViewCase({ id: creator, role: 'LOAN_OPERATIONS' }, loanCase)).toBe(false);
  });
});
