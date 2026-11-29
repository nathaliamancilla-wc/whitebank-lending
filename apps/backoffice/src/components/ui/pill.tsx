import { type CaseStatus, type DecisionOutcome, OUTCOME_LABEL, STATUS_LABEL } from '@/lib/cases';
import { OUTCOME_TONE, STATUS_TONE, type Tone, TONE_PILL } from '@/lib/status-tone';

/** A fully rounded status pill. The text is always the label: colour is never the only signal. */
export function Pill({ tone, children, 'data-testid': testId, className = '' }: { tone: Tone; children: React.ReactNode; 'data-testid'?: string; className?: string }) {
  return (
    <span
      data-testid={testId}
      data-tone={tone}
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONE_PILL[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** A case status with its label and tone. */
export function StatusPill({ status, 'data-testid': testId }: { status: CaseStatus; 'data-testid'?: string }) {
  return (
    <Pill tone={STATUS_TONE[status]} data-testid={testId}>
      {STATUS_LABEL[status]}
    </Pill>
  );
}

/** A decision outcome with its label and tone. */
export function OutcomePill({ outcome, 'data-testid': testId }: { outcome: DecisionOutcome; 'data-testid'?: string }) {
  return (
    <Pill tone={OUTCOME_TONE[outcome]} data-testid={testId}>
      {OUTCOME_LABEL[outcome]}
    </Pill>
  );
}
