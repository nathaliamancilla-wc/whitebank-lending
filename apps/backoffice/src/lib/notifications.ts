import type { ApprovalBlock, ApprovalQueueItem, BookingQueueItem, ReferralQueueItem } from './cases';
import { formatPesos } from './money';
import type { LandingQueue, StaffUser } from './session';

/** What kind of work an entry is; the bell shows an icon for each. */
export type WaitingKind = 'recommend' | 'approve' | 'decline-only' | 'prepare' | 'check' | 'retry';

/** One case waiting for the signed-in user, as the bell lists it. */
export interface WaitingItem {
  caseId: string;
  reference: string;
  applicantName: string;
  kind: WaitingKind;
  /** A plain sentence: whose loan, how much, and what to do next (A-87). */
  text: string;
  /** The case, opened at the section where the user acts. */
  href: string;
}

export interface WaitingWork {
  count: number;
  items: WaitingItem[];
  queueHref: string;
  queueLabel: string;
}

/** The bell's state: the user's waiting work, `'unavailable'` when the queue could not be read, or null (no queue: the testing account). */
export type BellState = WaitingWork | 'unavailable' | null;

const QUEUE_LABEL: Record<LandingQueue, string> = { referrals: 'Referrals', approvals: 'Approvals', bookings: 'Bookings' };

const at = (id: string, section: 'referral' | 'booking') => `/cases/${encodeURIComponent(id)}#${section}`;

/** "Ana Dizon's ₱60,000.00" — display only, from integer centavos (ADR-001 R7). */
const whose = (name: string, centavos: number) => `${name}'s ${formatPesos(centavos)}`;

/** Why a blocked approval cannot be approved, as a sentence (refine-bell-and-filters D1). */
function blockedSentence(reason: ApprovalBlock | null, loan: string, name: string, amount: string): string {
  switch (reason) {
    case 'ABOVE_AUTHORITY':
      return `${loan} loan is above your approval authority. Another approver can approve it, or you can decline it.`;
    case 'GRADE_NOT_ALLOWED':
      return `${loan} loan has a grade you cannot approve. Another approver can approve it, or you can decline it.`;
    case 'DECLINE_RECOMMENDED':
      return `The officer recommended declining ${name}'s ${amount} loan. You can decline it.`;
    case 'NO_APPROVABLE_GRADE':
      return `${loan} loan has no approvable grade, so it can only be declined.`;
    default:
      return `You cannot approve ${name}'s ${amount} loan. You can decline it.`;
  }
}

/**
 * The cases waiting for the signed-in user, from their role's queue
 * (staff-console spec, "The top bar shows the work waiting for the user";
 * add-audit-log-and-alerts D5, refine-bell-and-filters D1; A-84, A-87). Each
 * entry is a plain sentence. A booking awaiting its check that the user
 * prepared is left out: they cannot check their own booking (maker-checker,
 * R5). Display only: the API still refuses the maker (ADR-002 R8).
 */
export function waitingWorkFor(user: Pick<StaffUser, 'id'>, queue: LandingQueue, items: unknown[]): WaitingWork {
  let waiting: WaitingItem[];
  if (queue === 'referrals') {
    waiting = (items as ReferralQueueItem[]).map((i) => ({
      caseId: i.id,
      reference: i.reference,
      applicantName: i.applicantName,
      kind: 'recommend',
      text: `${whose(i.applicantName, i.amountCentavos)} application was referred to you. Recommend a decision.`,
      href: at(i.id, 'referral'),
    }));
  } else if (queue === 'approvals') {
    waiting = (items as ApprovalQueueItem[]).map((i) => {
      // A counter-offer is decided at its own amount; otherwise the requested amount.
      const centavos = i.recommendation.amountCentavos ?? i.requested.amountCentavos;
      const loan = whose(i.applicantName, centavos);
      return {
        caseId: i.id,
        reference: i.reference,
        applicantName: i.applicantName,
        kind: i.approvable ? 'approve' : 'decline-only',
        text: i.approvable ? `${loan} loan is waiting for your approval or decline.` : blockedSentence(i.notApprovableReason, loan, i.applicantName, formatPesos(centavos)),
        href: at(i.id, 'referral'),
      };
    });
  } else {
    waiting = (items as BookingQueueItem[]).flatMap((i): WaitingItem[] => {
      if (i.stage === 'AWAITING_CHECK' && i.preparedBy?.id === user.id) return []; // the maker's own booking (R5)
      const loan = whose(i.applicantName, i.amountCentavos);
      const amount = formatPesos(i.amountCentavos);
      const base = { caseId: i.id, reference: i.reference, applicantName: i.applicantName, href: at(i.id, 'booking') };
      if (i.stage === 'READY_TO_PREPARE') return [{ ...base, kind: 'prepare', text: `${loan} loan is signed. Prepare its booking.` }];
      if (i.stage === 'AWAITING_CHECK') {
        const by = i.preparedBy ? ` was prepared by ${i.preparedBy.displayName} and` : '';
        return [{ ...base, kind: 'check', text: `${loan} booking${by} is waiting for your check.` }];
      }
      const text =
        i.status === 'BOOKING_FAILED'
          ? `Booking ${i.applicantName}'s ${amount} loan failed at the simulated core. Retry the booking.`
          : i.status === 'BOOKED'
            ? `${loan} loan is booked but not paid out yet. Retry the payout.`
            : `Paying out ${i.applicantName}'s ${amount} loan failed. Retry the payout.`;
      return [{ ...base, kind: 'retry', text }];
    });
  }
  return { count: waiting.length, items: waiting, queueHref: `/queues/${queue}`, queueLabel: QUEUE_LABEL[queue] };
}
