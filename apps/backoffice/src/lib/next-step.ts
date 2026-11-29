import { approvalBlockFor, approvalBlockNote, type CaseView } from './cases';
import type { StaffUser } from './session';

/**
 * The "Next action" pointer on the case page (refresh-backoffice-ui design D6).
 * It names the step the viewer can take now and the section holding its
 * controls. It mirrors the visibility conditions of the sections themselves
 * (referral-section, offer-section, booking-section, the decision section) and
 * acts on nothing: hiding is a convenience, the API decides (ADR-002 R8).
 */
export type SectionId = 'overview' | 'decision' | 'referral' | 'offer' | 'booking' | 'loan' | 'history';

export interface NextStep {
  text: string;
  sectionId: SectionId;
  /** The step is someone else's; the viewer only waits. */
  waiting?: boolean;
}

export const NO_ACTION_TEXT = 'No action for your role at this stage.';
/** The testing account reads every case and acts on none (A-66). */
export const TESTING_NO_ACTION_TEXT = 'Testing accounts take no case actions.';

/** What the Next action panel says when the viewer has no step. */
export function noActionTextFor(viewer: Pick<StaffUser, 'role'>): string {
  return viewer.role === 'TEST_ADMIN' ? TESTING_NO_ACTION_TEXT : NO_ACTION_TEXT;
}

export function nextStepFor(c: CaseView, viewer: StaffUser): NextStep | null {
  if (viewer.role === 'TEST_ADMIN') return null;
  const creator = viewer.role === 'LOAN_OFFICER' && viewer.id === c.createdBy.id;
  const ops = viewer.role === 'LOAN_OPERATIONS';

  switch (c.status) {
    case 'SUBMITTED':
      return creator && !c.decision ? { text: 'Run the automated decision on this application.', sectionId: 'decision' } : null;

    case 'REFERRED':
      if (creator && c.referral?.canDecideAgain) {
        return {
          text: 'A provider was unavailable when this case was decided. Decide the case again once it is back, or recommend decline.',
          sectionId: 'referral',
        };
      }
      return creator && c.referral
        ? { text: 'Review why it was referred and recommend a decision: approve as requested, counter-offer or decline.', sectionId: 'referral' }
        : null;

    case 'PENDING_APPROVAL': {
      const r = c.referral?.recommendation;
      if (viewer.role !== 'APPROVER' || !r) return null;
      const block = approvalBlockFor(viewer, r, c.decision?.grade ?? null);
      return block
        ? { text: `${approvalBlockNote(block, viewer.authorityCentavos)} You can still decline it, with a reason.`, sectionId: 'referral' }
        : { text: 'Approve the officer’s recommendation, or decline it with a reason.', sectionId: 'referral' };
    }

    case 'APPROVED':
      return creator && c.offer ? { text: 'Record the borrower’s answer to the offer (simulated borrower action).', sectionId: 'offer' } : null;

    case 'SIGNED':
      return ops && c.bookingChecklist ? { text: 'Tick the pre-booking checklist, then prepare the booking.', sectionId: 'booking' } : null;

    case 'PENDING_BOOKING_CHECK':
      if (!ops || !c.bookingChecklist) return null;
      return c.booking?.preparedBy.id === viewer.id
        ? { text: 'You prepared this booking. Another loan operations user must check it.', sectionId: 'booking', waiting: true }
        : { text: 'Check this booking: approve it to book and disburse the loan, or reject it with a reason.', sectionId: 'booking' };

    case 'BOOKING_FAILED':
      return ops && c.bookingChecklist
        ? { text: 'The booking failed at the simulated core. Retry it: the same key means it can never create a second account.', sectionId: 'booking' }
        : null;

    case 'BOOKED':
    case 'DISBURSEMENT_FAILED':
      return ops && c.bookingChecklist
        ? { text: 'The disbursement has not completed. Retry it: the same key means it can never be paid twice.', sectionId: 'booking' }
        : null;

    default:
      return null;
  }
}
