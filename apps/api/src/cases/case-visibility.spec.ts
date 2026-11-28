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
  });

  // Replaces the slice-1 assertion "approvers see no case in any status": the
  // access-control requirement changed in add-referral-approval (A-48, A-49).
  it('R4: approvers see cases awaiting approval and the cases they decided', () => {
    const rina = { id: '44444444-4444-4444-8444-444444444444', role: 'APPROVER' as const };
    const jose = { id: '55555555-5555-4555-8555-555555555555', role: 'APPROVER' as const };
    for (const status of CASE_STATUSES) {
      for (const approver of [rina, jose]) expect(canViewCase(approver, { createdBy: creator, status })).toBe(status === 'PENDING_APPROVAL');
    }
    for (const status of ['APPROVED', 'DECLINED', 'SIGNED', 'DISBURSED'] as const) {
      expect(canViewCase(rina, { createdBy: creator, status }, { decidedBy: rina.id })).toBe(true);
      expect(canViewCase(jose, { createdBy: creator, status }, { decidedBy: rina.id })).toBe(false);
    }
    // A referred case nobody has recommended on yet is not before approvers.
    expect(canViewCase(rina, { createdBy: creator, status: 'REFERRED' })).toBe(false);
  });

  it('R4: only the creating officer can view a case in this slice', () => {
    expect(canViewCase({ id: creator, role: 'LOAN_OFFICER' }, loanCase)).toBe(true);
    expect(canViewCase({ id: '22222222-2222-4222-8222-222222222222', role: 'LOAN_OFFICER' }, loanCase)).toBe(false);
    // Even with a matching ID, other roles do not see a Submitted case.
    expect(canViewCase({ id: creator, role: 'APPROVER' }, loanCase)).toBe(false);
    expect(canViewCase({ id: creator, role: 'LOAN_OPERATIONS' }, loanCase)).toBe(false);
  });
});
