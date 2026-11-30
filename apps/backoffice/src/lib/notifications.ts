import { APPROVAL_BLOCK_FLAG, type ApprovalQueueItem, type BookingQueueItem, type ReferralQueueItem } from './cases';
import type { LandingQueue, StaffUser } from './session';

/** One case waiting for the signed-in user, as the bell lists it. */
export interface WaitingItem {
  caseId: string;
  reference: string;
  applicantName: string;
  /** What the user does next, in plain words. */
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

/**
 * The cases waiting for the signed-in user, from their role's queue
 * (staff-console spec, "The top bar shows the work waiting for the user";
 * add-audit-log-and-alerts D5, A-84). A booking awaiting its check that the
 * user prepared is left out: they cannot check their own booking (maker-checker,
 * R5). Display only: the API still refuses the maker (ADR-002 R8).
 */
export function waitingWorkFor(user: Pick<StaffUser, 'id'>, queue: LandingQueue, items: unknown[]): WaitingWork {
  let waiting: WaitingItem[];
  if (queue === 'referrals') {
    waiting = (items as ReferralQueueItem[]).map((i) => ({ caseId: i.id, reference: i.reference, applicantName: i.applicantName, text: 'Recommend a decision', href: at(i.id, 'referral') }));
  } else if (queue === 'approvals') {
    waiting = (items as ApprovalQueueItem[]).map((i) => ({
      caseId: i.id,
      reference: i.reference,
      applicantName: i.applicantName,
      // Not approvable: the same reason the approvals queue flags (code review 1), never a blanket "decline only".
      // An unknown or missing reason on a case that cannot be approved still never reads "Approve or decline".
      text: i.approvable ? 'Approve or decline' : ((i.notApprovableReason && APPROVAL_BLOCK_FLAG[i.notApprovableReason]) || 'Cannot approve: decline or leave it for another approver'),
      href: at(i.id, 'referral'),
    }));
  } else {
    waiting = (items as BookingQueueItem[]).flatMap((i) => {
      if (i.stage === 'AWAITING_CHECK' && i.preparedBy?.id === user.id) return []; // the maker's own booking (R5)
      const text = i.stage === 'READY_TO_PREPARE' ? 'Prepare booking' : i.stage === 'AWAITING_CHECK' ? 'Check booking' : 'Retry needed';
      return [{ caseId: i.id, reference: i.reference, applicantName: i.applicantName, text, href: at(i.id, 'booking') }];
    });
  }
  return { count: waiting.length, items: waiting, queueHref: `/queues/${queue}`, queueLabel: QUEUE_LABEL[queue] };
}
