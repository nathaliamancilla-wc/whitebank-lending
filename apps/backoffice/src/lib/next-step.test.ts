import { describe, expect, it } from 'vitest';
import { APPROVED_CASE, DISBURSED_CASE, ELLA, MARCO, PAOLO, PENDING_CASE, RINA, SIGNED_CASE } from '@/app/cases/[id]/test-fixtures';
import type { CaseView, ReferralView } from './cases';
import { nextStepFor } from './next-step';
import type { StaffUser } from './session';

const ANDREA: StaffUser = { ...PAOLO, id: 'u-andrea', displayName: 'Andrea Lim' };
const APPROVER: StaffUser = { ...RINA, authorityCentavos: 100_000_000, allowedGrades: ['A', 'B', 'C'] };
const JOSE: StaffUser = { ...RINA, id: 'u-jose', displayName: 'Jose Santos', authorityCentavos: 20_000_000, allowedGrades: ['A', 'B', 'C'] };

const REFERRAL: ReferralView = {
  automatedRecommendation: { kind: 'APPROVE_AS_REQUESTED', amountCentavos: 40_000_000, tenorMonths: 24 },
  approvableGrade: true,
  canDecideAgain: false,
  recommendation: null,
  decision: null,
};
const SUBMITTED: CaseView = { ...APPROVED_CASE, status: 'SUBMITTED', decision: null, offer: null, bookingChecklist: null };
const REFERRED: CaseView = { ...APPROVED_CASE, status: 'REFERRED', offer: null, bookingChecklist: null, referral: REFERRAL };
const PENDING_APPROVAL: CaseView = {
  ...REFERRED,
  status: 'PENDING_APPROVAL',
  amountCentavos: 40_000_000,
  decision: { ...APPROVED_CASE.decision!, outcome: 'REFERRED', grade: 'B' },
  referral: {
    ...REFERRAL,
    recommendation: {
      kind: 'APPROVE_AS_REQUESTED', amountCentavos: 40_000_000, tenorMonths: 24, overrideReason: null, rationale: null,
      recommendedBy: { id: PAOLO.id, displayName: 'Paolo Tan' }, recommendedAt: '2026-11-28T07:05:00.000Z',
    },
  },
};

const step = (c: CaseView, v: StaffUser) => nextStepFor(c, v);

describe('next step (Next action pointer)', () => {
  it('the creating officer runs the decision, recommends, and records the borrower answer', () => {
    expect(step(SUBMITTED, PAOLO)).toMatchObject({ sectionId: 'decision' });
    expect(step(REFERRED, PAOLO)?.text).toMatch(/recommend a decision/);
    expect(step(REFERRED, PAOLO)?.sectionId).toBe('referral');
    expect(step(APPROVED_CASE, PAOLO)).toMatchObject({ sectionId: 'offer' });
  });

  it('R4: another officer and other roles have no step on the officer’s work', () => {
    for (const c of [SUBMITTED, REFERRED, APPROVED_CASE]) {
      expect(step(c, ANDREA)).toBeNull();
      expect(step(c, APPROVER)).toBeNull();
      expect(step(c, MARCO)).toBeNull();
    }
  });

  it('V3: an approver within authority approves or declines', () => {
    expect(step(PENDING_APPROVAL, APPROVER)?.text).toMatch(/^Approve the officer’s recommendation/);
    expect(step(PENDING_APPROVAL, PAOLO)).toBeNull();
  });

  it('V4: an approver above authority is told so and can still decline', () => {
    const s = step(PENDING_APPROVAL, JOSE);
    expect(s?.text).toContain('above your approval authority of ₱200,000.00');
    expect(s?.text).toContain('You can still decline it');
    expect(s?.sectionId).toBe('referral');
  });

  it('loan operations: prepare, check, wait as maker, and retry', () => {
    expect(step(SIGNED_CASE, MARCO)).toMatchObject({ sectionId: 'booking' });
    expect(step(SIGNED_CASE, MARCO)?.text).toMatch(/prepare the booking/);
    // PENDING_CASE was prepared by Marco.
    expect(step(PENDING_CASE, MARCO)).toMatchObject({ waiting: true, sectionId: 'booking' });
    expect(step(PENDING_CASE, MARCO)?.text).toMatch(/Another loan operations user must check it/);
    expect(step(PENDING_CASE, ELLA)?.text).toMatch(/^Check this booking/);
    expect(step({ ...PENDING_CASE, status: 'BOOKING_FAILED' }, MARCO)?.text).toMatch(/Retry it/);
    expect(step({ ...DISBURSED_CASE, status: 'DISBURSEMENT_FAILED' }, MARCO)?.text).toMatch(/never be paid twice/);
    expect(step({ ...DISBURSED_CASE, status: 'BOOKED' }, ELLA)?.sectionId).toBe('booking');
  });

  it('R4: nobody has a step on booking work outside loan operations, or on finished cases', () => {
    for (const v of [PAOLO, APPROVER]) {
      expect(step(SIGNED_CASE, v)).toBeNull();
      expect(step(PENDING_CASE, v)).toBeNull();
    }
    for (const v of [PAOLO, APPROVER, MARCO]) {
      expect(step(DISBURSED_CASE, v)).toBeNull();
      expect(step({ ...APPROVED_CASE, status: 'DECLINED' }, v)).toBeNull();
      expect(step({ ...APPROVED_CASE, status: 'AUTO_DECLINED' }, v)).toBeNull();
      expect(step({ ...APPROVED_CASE, status: 'OFFER_DECLINED' }, v)).toBeNull();
    }
  });

  it('X3: the next action points to deciding again', () => {
    const outage: CaseView = { ...REFERRED, referral: { ...REFERRAL, approvableGrade: false, canDecideAgain: true } };
    const step = nextStepFor(outage, PAOLO);
    expect(step?.sectionId).toBe('referral');
    expect(step?.text).toContain('A provider was unavailable');
    expect(step?.text).toContain('Decide the case again once it is back, or recommend decline.');
    expect(nextStepFor(REFERRED, PAOLO)?.text).not.toContain('provider');
  });
});
