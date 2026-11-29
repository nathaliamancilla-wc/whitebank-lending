import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Facts } from '@/components/ui/format';
import { Pill, StatusPill } from '@/components/ui/pill';
import { SectionNav } from '@/components/ui/section-nav';
import { Timeline } from '@/components/ui/timeline';
import { type CaseView, STATUS_LABEL } from '@/lib/cases';
import { formatDateTime } from '@/lib/format';
import { historyActionLabel } from '@/lib/history-labels';
import { formatPesos } from '@/lib/money';
import { ROLE_LABEL, type StaffUser } from '@/lib/session';
import { BookingSection } from './booking-section';
import { CaseHeader } from './case-header';
import { DecisionCard } from './decision-section';
import { LoanAccountSection } from './loan-account-section';
import { NextAction } from './next-action';
import { OfferSection } from './offer-section';
import { ReferralSection } from './referral-section';
import { RunDecisionButton } from './run-decision-button';

/** Whether the booking section shows anything for this case (it mirrors BookingSection's own rule). */
function hasBooking(c: CaseView): boolean {
  return c.bookingChecklist !== null && c.status !== 'APPROVED' && c.status !== 'OFFER_DECLINED';
}

/**
 * A case as the loan file (refresh-backoffice-ui design D6): the header and
 * pipeline, a sticky section menu, every section rendered on the left, and the
 * viewer's next action with the activity history on the right. Each section
 * keeps its own controls and conditions; nothing here decides anything.
 */
export function CaseDetail({ loanCase: c, viewer }: { loanCase: CaseView; viewer: StaffUser }) {
  const sections = [
    { id: 'overview', label: 'Overview' },
    { id: 'decision', label: 'Decision' },
    ...(c.referral ? [{ id: 'referral', label: 'Referral' }] : []),
    ...(c.offer ? [{ id: 'offer', label: 'Offer' }] : []),
    ...(hasBooking(c) ? [{ id: 'booking', label: 'Booking' }] : []),
    ...(c.loanAccount ? [{ id: 'loan', label: 'Loan' }] : []),
    { id: 'history', label: 'History' },
  ];

  return (
    <article>
      <CaseHeader loanCase={c} viewer={viewer} />

      <div className="sticky top-16 z-20 -mx-4 mb-5 flex flex-wrap items-center gap-3 border-b border-ink-800/8 bg-cloud/95 px-4 py-2.5 backdrop-blur sm:-mx-8 sm:px-8 2xl:-mx-10 2xl:px-10">
        <SectionNav sections={sections} label="Loan file sections" />
        <p aria-hidden="true" className="ml-auto hidden items-center gap-2 text-[13px] lg:flex">
          <span className="font-mono text-ink-800">{c.reference}</span>
          <span className="text-slate-500">{c.applicant.fullName}</span>
          <StatusPill status={c.status} />
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card id="overview" title="Overview" tag="Application as submitted">
            <Facts
              rows={[
                ['Applicant', `${c.applicant.fullName} (born ${c.applicant.birthDate})`],
                ['Amount', formatPesos(c.amountCentavos)],
                ['Tenor', `${c.tenorMonths} months`],
                ['Declared monthly income', formatPesos(c.declaredMonthlyIncomeCentavos)],
                ['Product', `Personal loan ${c.productCode} (${c.productConfigVersion})`],
                ['Created by', `${c.createdBy.displayName}, ${formatDateTime(c.createdAt)}`],
              ]}
            />
          </Card>

          <DecisionCard decision={c.decision} earlier={c.earlierDecisions}>
            <div className="flex flex-col items-start gap-3 rounded-field border border-dashed border-slate-300 px-4 py-4 text-[13.5px] text-slate-600">
              <p>Not decided yet.</p>
              {/* The creating officer only (the same condition as nextStepFor); others, the testing account included, see none. The API checks again (A-54). */}
              {c.status === 'SUBMITTED' && viewer.role === 'LOAN_OFFICER' && viewer.id === c.createdBy.id && <RunDecisionButton caseId={c.id} />}
            </div>
          </DecisionCard>

          <ReferralSection loanCase={c} viewer={viewer} />
          <OfferSection loanCase={c} viewer={viewer} />
          <BookingSection loanCase={c} viewer={viewer} />
          <LoanAccountSection loanCase={c} />
        </div>

        {/* Below lg the aside dissolves into the grid: Next action first, history last. */}
        <aside aria-label="Next action and history" className="flex min-w-0 flex-col gap-5 max-lg:contents lg:sticky lg:top-36 lg:max-h-[calc(100vh-10rem)] lg:self-start lg:overflow-y-auto">
          <div className="max-lg:order-first">
            <NextAction loanCase={c} viewer={viewer} />
          </div>
          <Card className="max-lg:order-last" id="history" title="History" tag={`${c.history.length} ${c.history.length === 1 ? 'entry' : 'entries'}`}>
            <Timeline
              label="Activity history"
              itemTestId="history-row"
              items={c.history.map((h, i) => ({
                key: String(i),
                title: historyActionLabel(h.action),
                meta: (
                  <span className="mt-0.5 flex items-center gap-1.5">
                    <Avatar name={h.actor.displayName} size="xs" />
                    <span>
                      {h.actor.displayName} ({ROLE_LABEL[h.actor.role]}) · {formatDateTime(h.occurredAt)}
                    </span>
                  </span>
                ),
                detail: (
                  <span className="flex flex-wrap items-center gap-1.5">
                    {h.fromStatus ? `${STATUS_LABEL[h.fromStatus]} → ` : ''}
                    {STATUS_LABEL[h.toStatus]}
                    <Pill tone="neutral" className="font-mono !text-[10px]">
                      {h.action}
                    </Pill>
                  </span>
                ),
              }))}
            />
          </Card>
        </aside>
      </div>
    </article>
  );
}
