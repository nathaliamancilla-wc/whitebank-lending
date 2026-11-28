import { type CaseView, type DecisionView, OUTCOME_LABEL, SIMULATED_PROVIDER_LABEL, STATUS_LABEL, SYNTHETIC_LABEL } from '@/lib/cases';
import { BookingSection } from './booking-section';
import { LoanAccountSection } from './loan-account-section';
import { OfferSection } from './offer-section';
import { ReferralSection } from './referral-section';
import { RunDecisionButton } from './run-decision-button';
import { formatPesos } from '@/lib/money';
import { ROLE_LABEL, type StaffUser } from '@/lib/session';

/** Shown in Philippine time, the bank's time zone. */
function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
}

/** A case as the API returns it: details and its history, oldest first. */
export function CaseDetail({ loanCase: c, viewer }: { loanCase: CaseView; viewer: StaffUser }) {
  const rows: [string, string][] = [
    ['Applicant', `${c.applicant.fullName} (born ${c.applicant.birthDate})`],
    ['Amount', formatPesos(c.amountCentavos)],
    ['Tenor', `${c.tenorMonths} months`],
    ['Declared monthly income', formatPesos(c.declaredMonthlyIncomeCentavos)],
    ['Product', `Personal loan ${c.productCode} (${c.productConfigVersion})`],
    ['Created by', `${c.createdBy.displayName}, ${formatTime(c.createdAt)}`],
  ];
  return (
    <article className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-mono text-2xl font-bold" data-testid="case-reference">
          {c.reference}
        </h1>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold" data-testid="case-status">
          {STATUS_LABEL[c.status]}
        </span>
      </div>
      <p className="text-xs text-amber-800" data-testid="synthetic-label">
        {SYNTHETIC_LABEL}
      </p>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-[max-content_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-500">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="text-lg font-semibold">Decision</h2>
        {c.decision ? (
          <DecisionSection decision={c.decision} />
        ) : (
          <div className="mt-2 flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
            <p>Not decided yet.</p>
            {/* Only the creating officer can see a Submitted case, and the API checks again. */}
            {c.status === 'SUBMITTED' && <RunDecisionButton caseId={c.id} />}
          </div>
        )}
      </section>
      <ReferralSection loanCase={c} viewer={viewer} />
      <OfferSection loanCase={c} viewer={viewer} />
      <BookingSection loanCase={c} viewer={viewer} />
      <LoanAccountSection loanCase={c} />
      <section>
        <h2 className="text-lg font-semibold">History</h2>
        <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">When</th>
                <th className="px-4 py-2 font-medium">Who</th>
                <th className="px-4 py-2 font-medium">Action</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {c.history.map((h, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-0" data-testid="history-row">
                  <td className="px-4 py-2">{formatTime(h.occurredAt)}</td>
                  <td className="px-4 py-2">
                    {h.actor.displayName} <span className="text-slate-500">({ROLE_LABEL[h.actor.role]})</span>
                  </td>
                  <td className="px-4 py-2 font-mono text-xs">{h.action}</td>
                  <td className="px-4 py-2">
                    {h.fromStatus ? `${STATUS_LABEL[h.fromStatus]} → ` : ''}
                    {STATUS_LABEL[h.toStatus]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </article>
  );
}

const RESULT_LABEL = { pass: 'Pass', fail: 'Fail', not_evaluated: 'Not checked (provider unavailable)' } as const;

/** Outcome, score, reasons and rule results of the latest automated decision. */
function DecisionSection({ decision: d }: { decision: DecisionView }) {
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm" data-testid="decision">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p className="font-semibold" data-testid="decision-outcome">
          {OUTCOME_LABEL[d.outcome]}
        </p>
        <p>Score: {d.score === null ? 'not scored' : `${d.score} (grade ${d.grade})`}</p>
        {d.dtiPercent !== null && <p>Debt-to-income: {d.dtiPercent}%</p>}
      </div>
      {d.reasons.length > 0 && (
        <ul className="list-disc pl-5" aria-label="Reasons">
          {d.reasons.map((r) => (
            <li key={r.code} data-testid="decision-reason">
              {r.label}
            </li>
          ))}
        </ul>
      )}
      <ul className="grid gap-1 text-slate-600 sm:grid-cols-2" aria-label="Knockout rules">
        {d.ruleResults.map((r) => (
          <li key={r.rule}>
            {r.label}: <span className="font-medium">{RESULT_LABEL[r.result]}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">
        {d.rulesetVersion} · {d.scorecardVersion} · <span className="text-amber-800" data-testid="simulated-provider-label">{SIMULATED_PROVIDER_LABEL}</span>
      </p>
    </div>
  );
}
