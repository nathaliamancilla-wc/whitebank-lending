import { canViewCase } from './case-visibility';

describe('case visibility', () => {
  const creator = '11111111-1111-4111-8111-111111111111';
  const loanCase = { createdBy: creator };

  it('R4: only the creating officer can view a case in this slice', () => {
    expect(canViewCase({ id: creator, role: 'LOAN_OFFICER' }, loanCase)).toBe(true);
    expect(canViewCase({ id: '22222222-2222-4222-8222-222222222222', role: 'LOAN_OFFICER' }, loanCase)).toBe(false);
    // Even with a matching ID, other roles do not see a case in this slice.
    expect(canViewCase({ id: creator, role: 'APPROVER' }, loanCase)).toBe(false);
    expect(canViewCase({ id: creator, role: 'LOAN_OPERATIONS' }, loanCase)).toBe(false);
  });
});
