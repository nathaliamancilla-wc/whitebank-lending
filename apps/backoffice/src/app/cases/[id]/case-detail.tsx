import { historyTimelineItem } from '@/components/history-entry';
import { Card } from '@/components/ui/card';
import { Facts } from '@/components/ui/format';
import { Timeline } from '@/components/ui/timeline';
import type { CaseView } from '@/lib/cases';
import { formatDateTime } from '@/lib/format';
import { formatPesos } from '@/lib/money';
import type { StaffUser } from '@/lib/session';
import { BookingSection } from './booking-section';
import { CaseHeader } from './case-header';
import { DecisionCard } from './decision-section';
import { LoanAccountSection } from './loan-account-section';
import { NextAction } from './next-action';
import { OfferSection } from './offer-section';
import { ReferralSection } from './referral-section';
import { RunDecisionButton } from './run-decision-button';

/**
 * A case as the loan file (refresh-backoffice-ui design D6, polish-case-ui D6):
 * the header and pipeline, every section rendered on the left (no section
 * menu; the Next action panel links to the section to act in), and the
 * viewer's next action with the activity history on the right. Each section
 * keeps its own controls and conditions; nothing here decides anything.
 */
export function CaseDetail({ loanCase: c, viewer }: { loanCase: CaseView; viewer: StaffUser }) {
  return (
    <article>
      <CaseHeader loanCase={c} viewer={viewer} />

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
        <aside aria-label="Next action and history" className="flex min-w-0 flex-col gap-5 max-lg:contents lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
          <div className="max-lg:order-first">
            <NextAction loanCase={c} viewer={viewer} />
          </div>
          <Card className="max-lg:order-last" id="history" title="History" tag={`${c.history.length} ${c.history.length === 1 ? 'entry' : 'entries'}`}>
            <Timeline label="Activity history" itemTestId="history-row" items={c.history.map((h, i) => historyTimelineItem(h, String(i)))} />
          </Card>
        </aside>
      </div>
    </article>
  );
}
