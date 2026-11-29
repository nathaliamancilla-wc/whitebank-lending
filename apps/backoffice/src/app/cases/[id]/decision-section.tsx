import { CircleCheck, CircleDashed, CircleX, type LucideIcon } from 'lucide-react';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { DateTime } from '@/components/ui/format';
import { GradeBadge } from '@/components/ui/grade-badge';
import { OutcomePill, Pill } from '@/components/ui/pill';
import { type DecisionView, type EarlierDecisionView, providerFacts, SIMULATED_PROVIDER_LABEL } from '@/lib/cases';
import { bandsApplyTo, SCORE_BAND_SEGMENTS, SCORE_MAX, SCORE_MIN, scorePosition } from '@/lib/score-bands';
import { OUTCOME_TONE } from '@/lib/status-tone';

const RESULT: Record<DecisionView['ruleResults'][number]['result'], { label: string; icon: LucideIcon; className: string }> = {
  pass: { label: 'Pass', icon: CircleCheck, className: 'text-green-700' },
  fail: { label: 'Fail', icon: CircleX, className: 'text-red-700' },
  not_evaluated: { label: 'Not checked (provider unavailable)', icon: CircleDashed, className: 'text-slate-400' },
};

const PROVIDERS: { key: keyof DecisionView['providers']; label: string }[] = [
  { key: 'bureau', label: 'Credit bureau' },
  { key: 'kycAml', label: 'KYC/AML screening' },
  { key: 'core', label: 'Core banking (relationship)' },
];

const BAND_CLASS = { bad: 'bg-red-100', warn: 'bg-gold-100', ok: 'bg-green-100' } as const;

/** What the outcome means, in one line, above the details. */
function OutcomeCallout({ d }: { d: DecisionView }) {
  if (d.outcome === 'AUTO_APPROVED') {
    return (
      <Callout tone="ok" title="Auto-approved.">
        Score {d.score} (grade {d.grade}), every knockout rule passed and no referral trigger applied.
      </Callout>
    );
  }
  if (d.outcome === 'REFERRED') {
    return (
      <Callout tone="warn" title="Referred to human review.">
        The automated decision could not settle this case. The reasons are listed below; a loan officer recommends and an approver decides.
      </Callout>
    );
  }
  return (
    <Callout tone="bad" title="Auto-declined.">
      The application does not meet the lending rules. The reasons are listed below.
    </Callout>
  );
}

/** The scorecard's result: the number, the grade and, for scorecard v1, where it sits in the score bands (A-60). */
function ScoreCard({ d }: { d: DecisionView }) {
  if (d.score === null) {
    const knockedOut = d.ruleResults.some((r) => r.result === 'fail');
    return (
      <div className="rounded-field bg-slate-050 px-4 py-3">
        <p className="font-display text-2xl font-extrabold text-slate-400">Not scored</p>
        <p className="text-[13px] text-slate-600">
          {knockedOut ? 'A knockout rule ended the decision before scoring.' : 'A provider was unavailable, so the case was not scored and went to a person.'}
        </p>
      </div>
    );
  }
  const bands = bandsApplyTo(d);
  return (
    <div className="flex flex-col gap-5 rounded-field bg-slate-050 px-5 py-4 md:flex-row md:items-center">
      <div className="flex shrink-0 items-center gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Credit score</p>
          <p className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="font-display text-[44px] font-extrabold leading-none tracking-tight text-ink-800 tabular-nums">{d.score}</span>
            <span className="text-sm font-semibold text-slate-500">{` (grade ${d.grade})`}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Deterministic scorecard, no AI</p>
        </div>
        <GradeBadge grade={d.grade} size="lg" />
      </div>
      {bands && (
        <figure className="min-w-0 flex-1" aria-label={`Score ${d.score} on the ${SCORE_MIN} to ${SCORE_MAX} scale`}>
          <div className="relative">
            <div className="flex h-2.5 overflow-hidden rounded-full">
              {SCORE_BAND_SEGMENTS.map((b) => (
                <span key={b.label} className={BAND_CLASS[b.tone]} style={{ width: `${b.widthPercent}%` }} />
              ))}
            </div>
            <span aria-hidden="true" className="absolute -top-1 h-[18px] w-1 -translate-x-1/2 rounded-full bg-ink-800 ring-2 ring-paper" style={{ left: `${scorePosition(d.score)}%` }} />
          </div>
          <div className="mt-1.5 flex text-[11px] text-slate-500">
            {SCORE_BAND_SEGMENTS.map((b) => (
              <span key={b.label} style={{ width: `${b.widthPercent}%` }}>
                {b.label}
              </span>
            ))}
          </div>
          <figcaption className="mt-1 text-[11px] text-slate-500">
            Score bands of scorecard v1 ({SCORE_MIN}–{SCORE_MAX}). The outcome also depends on the rules and the amount, so a high score can still be referred.
          </figcaption>
        </figure>
      )}
    </div>
  );
}

/** Whether the stored inputs replay to the stored result with the stored versions (D8, close-audit-gaps D9). */
function ReplayCheck({ d }: { d: DecisionView }) {
  // An API older than the console sends no replay check; show the rest of the card (A-80, tolerate-api-skew).
  if (!d.replay) return null;
  return (
    <div data-testid="replay-check">
      <Callout tone={d.replay.identical ? 'ok' : 'bad'}>
        {d.replay.identical
          ? `Replay check: identical. Re-running the stored inputs with ${d.rulesetVersion} · ${d.scorecardVersion} gives the same outcome, score, grade and reasons.`
          : `Replay check: does not match. Re-running the stored inputs with ${d.rulesetVersion} · ${d.scorecardVersion} gives a different result. Report this case.`}
      </Callout>
    </div>
  );
}

/** Decisions superseded by deciding the case again after an outage (X3), oldest first. */
function EarlierDecisions({ earlier }: { earlier: EarlierDecisionView[] }) {
  if (earlier.length === 0) return null;
  return (
    <div>
      <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Earlier decisions</h3>
      <ul className="flex flex-col divide-y divide-ink-800/6 rounded-field border border-ink-800/8" aria-label="Earlier decisions">
        {earlier.map((e, i) => (
          <li key={`${e.decidedAt}-${i}`} className="flex flex-wrap items-center gap-2 px-3 py-2 text-[13px] text-ink-800" data-testid="earlier-decision">
            <OutcomePill outcome={e.outcome} />
            <span className="flex-1">{e.reasons.map((r) => r.label).join(' · ') || 'No reasons'}</span>
            <span className="text-xs text-slate-500">
              <DateTime iso={e.decidedAt} /> · {e.rulesetVersion} · {e.scorecardVersion}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Outcome, score, reasons, rule results, provider status and provider data of the latest automated decision (D7, V1, D8). */
export function DecisionSection({ decision: d, earlier = [] }: { decision: DecisionView; earlier?: EarlierDecisionView[] }) {
  const facts = providerFacts(d.providerData);
  return (
    <div className="flex flex-col gap-4" data-testid="decision">
      <OutcomeCallout d={d} />
      <ReplayCheck d={d} />
      <EarlierDecisions earlier={earlier} />
      <ScoreCard d={d} />
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(
          [
            ['Outcome', <OutcomePill key="o" outcome={d.outcome} data-testid="decision-outcome" />],
            ['Debt-to-income', d.dtiPercent !== null ? `${d.dtiPercent}%` : 'Not worked out'],
            ['Decided', <DateTime key="t" iso={d.decidedAt} />],
            ['Versions', `${d.rulesetVersion} · ${d.scorecardVersion}`],
          ] as [string, React.ReactNode][]
        ).map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-field border border-ink-800/8 px-3 py-2.5">
            <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">{label}</dt>
            <dd className="mt-1 text-[13.5px] font-semibold text-ink-800">{value}</dd>
          </div>
        ))}
      </dl>
      {d.reasons.length > 0 && (
        <div>
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Reasons</h3>
          <ul className="flex flex-col gap-1.5" aria-label="Reasons">
            {d.reasons.map((r) => (
              <li key={r.code} className="flex items-start gap-2 text-[13.5px] text-ink-800">
                <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${OUTCOME_TONE[d.outcome] === 'bad' ? 'bg-red-700' : 'bg-gold-500'}`} />
                <span data-testid="decision-reason">{r.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Knockout rules</h3>
          <ul className="flex flex-col divide-y divide-ink-800/6 rounded-field border border-ink-800/8" aria-label="Knockout rules">
            {d.ruleResults.map((r) => {
              const res = RESULT[r.result];
              const Icon = res.icon;
              return (
                <li key={r.rule} className="flex items-center gap-2.5 px-3 py-2 text-[13px]">
                  <Icon aria-hidden="true" size={17} className={`shrink-0 ${res.className}`} />
                  <span className="flex-1 text-ink-800">{r.label}</span>
                  <span className={`text-xs font-semibold ${res.className}`}>{res.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Providers</h3>
          <ul className="flex flex-col divide-y divide-ink-800/6 rounded-field border border-ink-800/8" aria-label="Providers">
            {PROVIDERS.map((p) => (
              <li key={p.key} className="flex flex-col gap-1 px-3 py-2 text-[13px]">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-ink-800">{p.label}</span>
                  {d.providers[p.key] === 'answered' ? <Pill tone="ok">Answered</Pill> : <Pill tone="bad">Unavailable</Pill>}
                </span>
                {facts[p.key].length > 0 && (
                  <span className="text-xs text-slate-500" data-testid={`provider-data-${p.key}`}>
                    {facts[p.key].join(' · ')}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-gold-700" data-testid="simulated-provider-label">
            {SIMULATED_PROVIDER_LABEL}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * The decision section's card, with or without a decision. Its tag names the
 * rule set and scorecard versions stored on the decision record (ADR-004;
 * design D17), never a fixed version.
 */
export function DecisionCard({
  decision,
  earlier = [],
  children,
}: {
  decision: DecisionView | null;
  earlier?: EarlierDecisionView[];
  children?: React.ReactNode;
}) {
  return (
    <Card id="decision" title="Decision" tag={decision ? `Automated · ${decision.rulesetVersion} · ${decision.scorecardVersion}` : undefined}>
      {decision ? <DecisionSection decision={decision} earlier={earlier} /> : children}
    </Card>
  );
}
