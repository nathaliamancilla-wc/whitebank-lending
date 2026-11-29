import { ArrowRight, Hourglass, Sparkles } from 'lucide-react';
import type { CaseView } from '@/lib/cases';
import { nextStepFor, noActionTextFor, type SectionId } from '@/lib/next-step';
import type { StaffUser } from '@/lib/session';

const SECTION_LABEL: Record<SectionId, string> = {
  overview: 'overview',
  decision: 'the decision',
  referral: 'the referral review',
  offer: 'the offer',
  booking: 'the booking',
  loan: 'the loan account',
  history: 'the history',
};

/**
 * "Next action" (refresh-backoffice-ui design D6): names the viewer's next
 * step and links to the section holding its controls. It never acts itself;
 * the controls stay in their sections and the API decides (ADR-002 R8).
 */
export function NextAction({ loanCase, viewer }: { loanCase: CaseView; viewer: StaffUser }) {
  const step = nextStepFor(loanCase, viewer);
  return (
    <section aria-labelledby="next-action-title" className="rounded-card bg-ink-800 px-5 py-4 text-paper shadow-lift" data-testid="next-action">
      <h2 id="next-action-title" className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-gold-200">
        {step?.waiting ? <Hourglass aria-hidden="true" size={14} /> : <Sparkles aria-hidden="true" size={14} />}
        Next action
      </h2>
      <p className="mt-2 text-[14px] font-semibold leading-snug text-paper">{step ? step.text : noActionTextFor(viewer)}</p>
      {step && (
        <a
          href={`#${step.sectionId}`}
          className="mt-3 inline-flex h-9 items-center gap-2 rounded-full bg-paper px-4 text-[13px] font-semibold text-ink-800 hover:bg-slate-100"
        >
          Go to {SECTION_LABEL[step.sectionId]}
          <ArrowRight aria-hidden="true" size={15} />
        </a>
      )}
    </section>
  );
}
