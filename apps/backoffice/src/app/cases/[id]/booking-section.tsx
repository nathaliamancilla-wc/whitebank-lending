'use client';

import { CircleCheck, CircleX } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { CHECKBOX_CLASS, Field, RadioCard, Textarea } from '@/components/ui/field';
import { Pill } from '@/components/ui/pill';
import type { CaseStatus, CaseView, ChecklistKey } from '@/lib/cases';
import { formatDateTime } from '@/lib/format';
import { formatPesos } from '@/lib/money';
import { ROLE_LABEL, type StaffUser } from '@/lib/session';
import { ActionButton } from './action-button';

/** Booking approval and both retries reach their outcome only at Disbursed (design D15, X2). */
const DISBURSED: readonly CaseStatus[] = ['DISBURSED'];
/** The error for each known status short of Disbursed. */
const NOT_FINISHED = 'The loan is booked, but the disbursement has not finished. Check Exceptions and retry the disbursement if needed.';
const BOOK_FAILURES: Partial<Record<CaseStatus, string>> = {
  BOOKING_FAILED: 'The core did not book the loan. It is in Exceptions: retry the booking.',
  DISBURSEMENT_FAILED: 'The loan is booked, but the disbursement failed. Retry the disbursement.',
  BOOKED: NOT_FINISHED,
};
const DISBURSE_FAILURES: Partial<Record<CaseStatus, string>> = {
  DISBURSEMENT_FAILED: 'The disbursement failed again. Retry the disbursement.',
  BOOKED: NOT_FINISHED,
};

const FAILURE_LABEL = { outage: 'service down', timeout: 'no answer in time', malformed: 'unusable reply' } as const;

/**
 * What enables Prepare booking (every item ticked) and Reject booking (a
 * reason), checked with Zod over react-hook-form state (align-with-brief D5).
 * Conveniences only: the API checks the checklist and the reason again (A-37, A-41).
 */
const checklistSchema = z.object({ decisionComplete: z.literal(true), offerAccepted: z.literal(true), documentsSigned: z.literal(true) });
const rejectReasonSchema = z.string().refine((s) => s.trim() !== '');
type BookingValues = Record<ChecklistKey, boolean> & { rejectReason: string };

/**
 * Pre-booking checklist, maker-checker actions and retries (loan-booking spec,
 * A-37). Buttons appear only for loan operations, and Approve/Reject only for a
 * user other than the maker; the API enforces all of it again.
 */
export function BookingSection({ loanCase: c, viewer }: { loanCase: CaseView; viewer: StaffUser }) {
  const { control, register } = useForm<BookingValues>({
    defaultValues: { decisionComplete: false, offerAccepted: false, documentsSigned: false, rejectReason: '' },
  });
  const values = useWatch({ control }) as BookingValues;
  const checkName = useId();
  // The checker's choice (polish-case-ui D2): nothing chosen at first.
  const [check, setCheck] = useState<'APPROVE' | 'REJECT' | null>(null);
  if (!c.bookingChecklist || c.status === 'APPROVED' || c.status === 'OFFER_DECLINED') return null;

  const ops = viewer.role === 'LOAN_OPERATIONS';
  const isMaker = c.booking?.preparedBy.id === viewer.id;
  const allTicked = checklistSchema.safeParse(values).success;
  const reason = values.rejectReason;
  const loan = `${formatPesos(c.offer?.amountCentavos ?? c.amountCentavos)} for ${c.offer?.tenorMonths ?? c.tenorMonths} months`;

  return (
    <Card id="booking" title="Booking" tag="Maker-checker, simulated core">
      <div className="flex flex-col gap-4 text-[13.5px]" data-testid="booking">
        {c.status === 'SIGNED' ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[13px] font-bold text-ink-800">Pre-booking checklist</legend>
            {c.bookingChecklist.map((item) => (
              <label key={item.key} className="flex items-center gap-3 rounded-field border border-ink-800/8 px-3 py-2.5 has-checked:border-green-100 has-checked:bg-green-050">
                <input
                  type="checkbox"
                  className={CHECKBOX_CLASS}
                  disabled={!ops || !item.passed}
                  {...register(item.key)}
                />
                <span className="flex-1 text-ink-800">{item.label}</span>
                <Pill tone={item.passed ? 'ok' : 'bad'}>{item.passed ? '(passes)' : '(does not pass)'}</Pill>
              </label>
            ))}
            {ops && (
              <ActionButton
                caseId={c.id}
                action="booking"
                label="Prepare booking"
                success="Booking prepared. Another loan operations user must check it."
                disabled={!allTicked}
                body={{ checklist: { decisionComplete: true, offerAccepted: true, documentsSigned: true } }}
                title="Prepare this booking?"
                description={<p>You confirm the checklist and send {loan} for a booking check. Another loan operations user must approve it. You cannot change the checklist after sending.</p>}
              />
            )}
          </fieldset>
        ) : (
          c.booking && (
            <div>
              <h3 className="mb-2 text-[13px] font-bold text-ink-800">Pre-booking checklist</h3>
              <ul className="flex flex-col divide-y divide-ink-800/6 rounded-field border border-ink-800/8" aria-label="Booking checklist">
                {c.booking.checklist.map((i) => (
                  <li key={i.key} className="flex items-center gap-2.5 px-3 py-2">
                    {i.passed ? <CircleCheck aria-hidden="true" size={17} className="text-green-700" /> : <CircleX aria-hidden="true" size={17} className="text-red-700" />}
                    <span className="flex-1 text-ink-800">{i.label}</span>
                    <span className={`text-xs font-semibold ${i.passed ? 'text-green-700' : 'text-red-700'}`}>{i.passed ? 'Passed' : 'Not passed'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        )}

        {c.booking && (
          <p className="text-slate-600" data-testid="booking-maker">
            Prepared by {c.booking.preparedBy.displayName}, {formatDateTime(c.booking.preparedAt)}.
            {c.booking.check &&
              (c.booking.check.outcome === 'APPROVED'
                ? ` Approved by ${c.booking.check.checkedBy.displayName}, ${formatDateTime(c.booking.check.checkedAt)}.`
                : ` Rejected by ${c.booking.check.checkedBy.displayName}: “${c.booking.check.reason}”.`)}
          </p>
        )}

        {c.status === 'PENDING_BOOKING_CHECK' && ops && isMaker && (
          <div data-testid="maker-waiting">
            <Callout tone="info">You prepared this booking. It is waiting for another loan operations user to check it.</Callout>
          </div>
        )}
        {c.status === 'PENDING_BOOKING_CHECK' && ops && !isMaker && (
          <div className="flex flex-col gap-4 border-t border-ink-800/8 pt-4" data-testid="booking-check">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-[15px] font-bold text-ink-800">Check this booking</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <RadioCard name={checkName} value="APPROVE" label="Approve" description="Book the loan in the core and disburse the principal" checked={check === 'APPROVE'} onChange={() => setCheck('APPROVE')} />
                <RadioCard name={checkName} value="REJECT" label="Reject" description="Send it back to Signed with a reason" checked={check === 'REJECT'} onChange={() => setCheck('REJECT')} />
              </div>
            </fieldset>
            {check === null && <p className="text-[13px] text-slate-500">Choose approve or reject.</p>}
            {check === 'APPROVE' && (
              <ActionButton
                caseId={c.id}
                action="booking/approval"
                label="Approve booking"
                success="Booking approved: the loan is booked and disbursed."
                succeedsWith={DISBURSED}
                failures={BOOK_FAILURES}
                title="Approve and book this loan?"
                description={<p>The simulated core creates the loan account and schedule for {loan}, then the principal is disbursed. This cannot be undone.</p>}
              />
            )}
            {check === 'REJECT' && (
              <div className="flex flex-col gap-4">
                <Field label="Reason for rejecting">
                  <Textarea maxLength={500} rows={2} {...register('rejectReason')} />
                </Field>
                <ActionButton
                  caseId={c.id}
                  action="booking/rejection"
                  label="Reject booking"
                  success="Booking rejected. The case is back to Signed."
                  variant="danger"
                  disabled={!rejectReasonSchema.safeParse(reason).success}
                  body={{ reason }}
                  title="Reject this booking?"
                  description={<p>The case goes back to Signed with your reason, and can be prepared again.</p>}
                />
              </div>
            )}
          </div>
        )}
        {c.status === 'BOOKING_FAILED' && ops && (
          <ActionButton
            caseId={c.id}
            action="booking/retry"
            label="Retry booking"
            success="Booking retried: the loan is booked and disbursed."
            succeedsWith={DISBURSED}
            failures={BOOK_FAILURES}
            title="Retry the booking?"
            description={<p>The same booking is sent to the simulated core again with the same key, so it can never create a second account.</p>}
          />
        )}
        {(c.status === 'DISBURSEMENT_FAILED' || c.status === 'BOOKED') && ops && (
          <ActionButton
            caseId={c.id}
            action="disbursement/retry"
            label="Retry disbursement"
            success="Disbursement retried: the loan is disbursed."
            succeedsWith={DISBURSED}
            failures={DISBURSE_FAILURES}
            title="Retry the disbursement?"
            description={<p>The principal is sent again with the same key, so it can never be paid twice.</p>}
          />
        )}

        {c.bookingAttempts.length > 0 && (
          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Calls to the simulated core and disbursement services</h3>
            <ul className="flex flex-col gap-1.5 text-[13px] text-slate-600" aria-label="Booking attempts">
              {c.bookingAttempts.map((a, i) => (
                <li key={i} data-testid="booking-attempt" className={a.outcome === 'FAILED' ? 'text-red-700' : ''}>
                  {formatDateTime(a.attemptedAt)} · {a.kind === 'BOOKING' ? 'Booking' : 'Disbursement'}{' '}
                  {a.outcome === 'SUCCEEDED' ? 'succeeded' : `failed (${a.failureReason ? FAILURE_LABEL[a.failureReason] : 'unknown'})`} · {a.actor.displayName} (
                  {ROLE_LABEL[a.actor.role]}) · <span className="font-mono text-xs">{a.idempotencyKey}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
