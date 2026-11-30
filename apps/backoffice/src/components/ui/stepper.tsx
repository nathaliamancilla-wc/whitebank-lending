import { Check, CircleSlash, type LucideIcon, Minus, TriangleExclamationPoint } from 'lucide-react';
import { STAGE_STATE_LABEL, type StageState } from '@/lib/pipeline';

/** The circle of each state (tokens only, polish-case-ui D7). */
const CIRCLE_CLASS: Record<StageState, string> = {
  done: 'bg-ink-800 text-paper',
  current: 'bg-paper text-ink-800 ring-2 ring-gold-500 shadow-card',
  skipped: 'border border-dashed border-slate-300 bg-paper text-slate-400',
  stopped: 'bg-red-050 text-red-700 ring-1 ring-red-100',
  failed: 'bg-red-050 text-red-700 ring-1 ring-red-100',
  upcoming: 'bg-paper text-slate-500 ring-1 ring-slate-300',
};

const LABEL_CLASS: Record<StageState, string> = {
  done: 'font-semibold text-ink-800',
  current: 'font-bold text-ink-800',
  skipped: 'font-medium text-slate-500',
  stopped: 'font-semibold text-red-700',
  failed: 'font-semibold text-red-700',
  upcoming: 'font-medium text-slate-500',
};

const STATE_ICON: Partial<Record<StageState, LucideIcon>> = { done: Check, skipped: Minus, stopped: CircleSlash, failed: TriangleExclamationPoint };

/** The line into a step is filled once the case has reached that step. */
const REACHED: readonly StageState[] = ['done', 'current', 'stopped', 'failed'];

/**
 * The case pipeline as a stepper: a circle per stage, joined by a line, with
 * its label underneath (polish-case-ui D7). Done stages show a check; the
 * current and upcoming ones their step number; skipped, stopped and failed
 * stages their icon. Each stage's state is also given as text ("Decision:
 * done"), so it is never colour or shape alone.
 */
export function Stepper({ stages, label = 'Case progress' }: { stages: { key: string; label: string; state: StageState }[]; label?: string }) {
  // The row scrolls sideways on narrow screens, which also clips vertically, so
  // it gets room for the current step's ring and shadow above and below.
  return (
    <ol aria-label={label} tabIndex={0} className="flex overflow-x-auto px-1 pb-1.5 pt-1.5" data-testid="pipeline">
      {stages.map((s, i) => {
        const Icon = STATE_ICON[s.state];
        return (
          <li
            key={s.key}
            data-state={s.state}
            aria-current={s.state === 'current' ? 'step' : undefined}
            className="relative flex min-w-[76px] flex-1 flex-col items-center gap-1.5 px-1 text-center"
          >
            {i > 0 && (
              <span
                aria-hidden="true"
                className={`absolute right-1/2 top-[13px] h-0.5 w-full ${REACHED.includes(s.state) ? 'bg-ink-800' : 'bg-slate-200'}`}
              />
            )}
            <span aria-hidden="true" className={`relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold tabular-nums ${CIRCLE_CLASS[s.state]}`}>
              {Icon ? <Icon size={14} strokeWidth={2.75} /> : i + 1}
            </span>
            <span className={`text-[11.5px] leading-tight ${LABEL_CLASS[s.state]}`}>{s.label}</span>
            <span className="sr-only">: {STAGE_STATE_LABEL[s.state]}</span>
          </li>
        );
      })}
    </ol>
  );
}
