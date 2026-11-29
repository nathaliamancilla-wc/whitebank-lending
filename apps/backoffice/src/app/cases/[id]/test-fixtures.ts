import type { CaseView } from '@/lib/cases';
import type { StaffUser } from '@/lib/session';

/** Test data only: a case at each booking stage and the seeded staff users. */

const user = (id: string, displayName: string, role: StaffUser['role']): StaffUser => ({
  id,
  username: displayName.toLowerCase().replace(' ', '.'),
  displayName,
  role,
  authorityCentavos: null,
  allowedGrades: null,
  landingQueue: role === 'LOAN_OFFICER' ? 'referrals' : role === 'APPROVER' ? 'approvals' : 'bookings',
});

export const PAOLO = user('u-paolo', 'Paolo Tan', 'LOAN_OFFICER');
export const ANDREA = user('u-andrea', 'Andrea Lim', 'LOAN_OFFICER');
export const MARCO = user('u-marco', 'Marco Bautista', 'LOAN_OPERATIONS');
export const ELLA = user('u-ella', 'Ella Reyes', 'LOAN_OPERATIONS');
export const RINA = user('u-rina', 'Rina Aquino', 'APPROVER');

const CHECKLIST = (signed: boolean) => [
  { key: 'decisionComplete' as const, label: 'Decision or approval complete', passed: true },
  { key: 'offerAccepted' as const, label: 'Offer accepted', passed: signed },
  { key: 'documentsSigned' as const, label: 'Documents signed', passed: signed },
];

export const APPROVED_CASE: CaseView = {
  id: '3b7c1f0e-2a4d-4e6f-8a1b-2c3d4e5f6a7b',
  reference: 'PL-000001',
  status: 'APPROVED',
  productCode: 'PL',
  productConfigVersion: 'v1',
  applicant: { id: 'a1', fullName: 'Maria Santos', birthDate: '1992-05-14' },
  amountCentavos: 15_000_000,
  tenorMonths: 24,
  declaredMonthlyIncomeCentavos: 8_500_000,
  createdBy: { id: PAOLO.id, displayName: 'Paolo Tan' },
  createdAt: '2026-11-28T07:00:00.000Z',
  updatedAt: '2026-11-28T07:00:00.000Z',
  history: [],
  decision: null,
  earlierDecisions: [],
  referral: null,
  offer: { amountCentavos: 15_000_000, tenorMonths: 24, grade: 'A', monthlyRateBp: 120, interestCentavos: 4_320_000, totalRepayableCentavos: 19_320_000, acceptance: null },
  bookingChecklist: CHECKLIST(false),
  booking: null,
  loanAccount: null,
  disbursement: null,
  bookingAttempts: [],
};

const ACCEPTANCE = { envelopeId: 'SIM-ENV-0123456789', signedAt: '2026-11-28T07:05:00.000Z', recordedBy: { id: PAOLO.id, displayName: 'Paolo Tan' }, simulated: true as const };

export const SIGNED_CASE: CaseView = {
  ...APPROVED_CASE,
  status: 'SIGNED',
  offer: { ...APPROVED_CASE.offer!, acceptance: ACCEPTANCE },
  bookingChecklist: CHECKLIST(true),
};

export const PENDING_CASE: CaseView = {
  ...SIGNED_CASE,
  status: 'PENDING_BOOKING_CHECK',
  booking: { preparedBy: { id: MARCO.id, displayName: 'Marco Bautista' }, preparedAt: '2026-11-28T07:10:00.000Z', checklist: CHECKLIST(true), check: null },
};

export const DISBURSED_CASE: CaseView = {
  ...PENDING_CASE,
  status: 'DISBURSED',
  booking: { ...PENDING_CASE.booking!, check: { checkedBy: { id: ELLA.id, displayName: 'Ella Reyes' }, outcome: 'APPROVED', reason: null, checkedAt: '2026-11-28T07:15:00.000Z' } },
  loanAccount: {
    accountNumber: 'SIM-PL-ABCDEF0123',
    principalCentavos: 15_000_000,
    interestCentavos: 4_320_000,
    totalCentavos: 19_320_000,
    monthlyRateBp: 120,
    tenorMonths: 24,
    bookingDate: '2026-11-28',
    schedule: Array.from({ length: 24 }, (_, i) => ({ installmentNumber: i + 1, dueDate: `20${27 + Math.floor((i + 11) / 12)}-01-28`, principalCentavos: 625_000, interestCentavos: 180_000, totalCentavos: 805_000 })),
    simulated: true,
  },
  disbursement: { reference: 'SIM-DSB-0123456789', amountCentavos: 15_000_000, disbursedAt: '2026-11-28T07:15:01.000Z', simulated: true },
  bookingAttempts: [
    { kind: 'BOOKING', outcome: 'SUCCEEDED', failureReason: null, idempotencyKey: 'book-3b7c', actor: { id: ELLA.id, displayName: 'Ella Reyes', role: 'LOAN_OPERATIONS' }, requestId: 'r1', attemptedAt: '2026-11-28T07:15:00.000Z' },
    { kind: 'DISBURSEMENT', outcome: 'SUCCEEDED', failureReason: null, idempotencyKey: 'disburse-3b7c', actor: { id: ELLA.id, displayName: 'Ella Reyes', role: 'LOAN_OPERATIONS' }, requestId: 'r1', attemptedAt: '2026-11-28T07:15:01.000Z' },
  ],
};
