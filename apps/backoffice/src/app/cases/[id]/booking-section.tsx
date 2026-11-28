'use client';

import { useState } from 'react';
import type { CaseView, ChecklistKey } from '@/lib/cases';
import { formatPesos } from '@/lib/money';
import { ROLE_LABEL, type StaffUser } from '@/lib/session';
import { ActionButton } from './action-button';

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
}

const FAILURE_LABEL = { outage: 'service down', timeout: 'no answer in time', malformed: 'unusable reply' } as const;

/**
 * Pre-booking checklist, maker-checker actions and retries (loan-booking spec,
 * A-37). Buttons appear only for loan operations, and Approve/Reject only for a
 * user other than the maker; the API enforces all of it again.
 */
export function BookingSection({ loanCase: c, viewer }: { loanCase: CaseView; viewer: StaffUser }) {
  const [ticked, setTicked] = useState<Record<ChecklistKey, boolean>>({ decisionComplete: false, offerAccepted: false, documentsSigned: false });
  const [reason, setReason] = useState('');
  if (!c.bookingChecklist || c.status === 'APPROVED' || c.status === 'OFFER_DECLINED') return null;

  const ops = viewer.role === 'LOAN_OPERATIONS';
  const isMaker = c.booking?.preparedBy.id === viewer.id;
  const allTicked = c.bookingChecklist.every((i) => ticked[i.key]);
  const loan = `${formatPesos(c.offer?.amountCentavos ?? c.amountCentavos)} for ${c.offer?.tenorMonths ?? c.tenorMonths} months`;

  return (
    <section>
      <h2 className="text-lg font-semibold">Booking</h2>
      <div className="mt-2 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 text-sm" data-testid="booking">
        {c.status === 'SIGNED' ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="font-medium">Pre-booking checklist</legend>
            {c.bookingChecklist.map((item) => (
              <label key={item.key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!ops || !item.passed}
                  checked={ticked[item.key]}
                  onChange={(e) => setTicked({ ...ticked, [item.key]: e.target.checked })}
                />
                <span>{item.label}</span>
                <span className={item.passed ? 'text-green-700' : 'text-red-700'}>{item.passed ? '(passes)' : '(does not pass)'}</span>
              </label>
            ))}
            {ops && (
              <ActionButton
                caseId={c.id}
                action="booking"
                label="Prepare booking"
                disabled={!allTicked}
                body={{ checklist: { decisionComplete: true, offerAccepted: true, documentsSigned: true } }}
                title="Prepare this booking?"
                description={<p>You confirm the checklist and send {loan} for a booking check. Another loan operations user must approve it.</p>}
              />
            )}
          </fieldset>
        ) : (
          c.booking && (
            <ul className="flex flex-col gap-1" aria-label="Booking checklist">
              {c.booking.checklist.map((i) => (
                <li key={i.key}>
                  {i.passed ? '✓' : '✗'} {i.label}
                </li>
              ))}
            </ul>
          )
        )}

        {c.booking && (
          <p data-testid="booking-maker">
            Prepared by {c.booking.preparedBy.displayName}, {formatTime(c.booking.preparedAt)}.
            {c.booking.check &&
              (c.booking.check.outcome === 'APPROVED'
                ? ` Approved by ${c.booking.check.checkedBy.displayName}, ${formatTime(c.booking.check.checkedAt)}.`
                : ` Rejected by ${c.booking.check.checkedBy.displayName}: “${c.booking.check.reason}”.`)}
          </p>
        )}

        {c.status === 'PENDING_BOOKING_CHECK' && ops && isMaker && (
          <p className="rounded-lg bg-slate-50 p-3 text-slate-700" data-testid="maker-waiting">
            You prepared this booking. It is waiting for another loan operations user to check it.
          </p>
        )}
        {c.status === 'PENDING_BOOKING_CHECK' && ops && !isMaker && (
          <div className="flex flex-col gap-3">
            <ActionButton
              caseId={c.id}
              action="booking/approval"
              label="Approve booking"
              title="Approve and book this loan?"
              description={<p>The simulated core creates the loan account and schedule for {loan}, then the principal is disbursed. This cannot be undone.</p>}
            />
            <label className="flex flex-col gap-1">
              <span className="font-medium">Reason for rejecting</span>
              <textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-slate-300 p-2" rows={2} />
            </label>
            <ActionButton
              caseId={c.id}
              action="booking/rejection"
              label="Reject booking"
              variant="secondary"
              disabled={reason.trim() === ''}
              body={{ reason }}
              title="Reject this booking?"
              description={<p>The case goes back to Signed with your reason, and can be prepared again.</p>}
            />
          </div>
        )}
        {c.status === 'BOOKING_FAILED' && ops && (
          <ActionButton
            caseId={c.id}
            action="booking/retry"
            label="Retry booking"
            title="Retry the booking?"
            description={<p>The same booking is sent to the simulated core again with the same key, so it can never create a second account.</p>}
          />
        )}
        {(c.status === 'DISBURSEMENT_FAILED' || c.status === 'BOOKED') && ops && (
          <ActionButton
            caseId={c.id}
            action="disbursement/retry"
            label="Retry disbursement"
            title="Retry the disbursement?"
            description={<p>The principal is sent again with the same key, so it can never be paid twice.</p>}
          />
        )}

        {c.bookingAttempts.length > 0 && (
          <div>
            <h3 className="font-medium">Calls to the simulated core and disbursement services</h3>
            <ul className="mt-1 flex flex-col gap-1 text-slate-700" aria-label="Booking attempts">
              {c.bookingAttempts.map((a, i) => (
                <li key={i} data-testid="booking-attempt">
                  {formatTime(a.attemptedAt)} · {a.kind === 'BOOKING' ? 'Booking' : 'Disbursement'}{' '}
                  {a.outcome === 'SUCCEEDED' ? 'succeeded' : `failed (${a.failureReason ? FAILURE_LABEL[a.failureReason] : 'unknown'})`} · {a.actor.displayName} (
                  {ROLE_LABEL[a.actor.role]}) · <span className="font-mono text-xs">{a.idempotencyKey}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
