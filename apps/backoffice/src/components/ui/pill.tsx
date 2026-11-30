import { type CaseStatus, type DecisionOutcome, OUTCOME_LABEL, STATUS_LABEL } from '@/lib/cases';
import { OUTCOME_TONE, STATUS_TONE, type Tone, TONE_PILL } from '@/lib/status-tone';

/**
 * A fully rounded status pill. The text is always the label: colour is never
 * the only signal. With `wrap` (inside a figure tile) a long label breaks onto
 * another line instead of running past the tile's edge (polish-case-ui D4).
 */
export function Pill({
  tone,
  children,
  wrap = false,
  'data-testid': testId,
  className = '',
}: {
  tone: Tone;
  children: React.ReactNode;
  wrap?: boolean;
  'data-testid'?: string;
  className?: string;
}) {
  return (
    <span
      data-testid={testId}
      data-tone={tone}
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${wrap ? 'max-w-full whitespace-normal text-left' : 'whitespace-nowrap'} ${TONE_PILL[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** A case status with its label and tone. */
export function StatusPill({ status, wrap, 'data-testid': testId }: { status: CaseStatus; wrap?: boolean; 'data-testid'?: string }) {
  return (
    <Pill tone={STATUS_TONE[status]} wrap={wrap} data-testid={testId}>
      {STATUS_LABEL[status]}
    </Pill>
  );
}

/** A decision outcome with its label and tone. */
export function OutcomePill({ outcome, wrap, 'data-testid': testId }: { outcome: DecisionOutcome; wrap?: boolean; 'data-testid'?: string }) {
  return (
    <Pill tone={OUTCOME_TONE[outcome]} wrap={wrap} data-testid={testId}>
      {OUTCOME_LABEL[outcome]}
    </Pill>
  );
}
