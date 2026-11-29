import { Check, CircleSlash, type LucideIcon, Minus, TriangleExclamationPoint } from 'lucide-react';
import { STAGE_STATE_LABEL, type StageState } from '@/lib/pipeline';

const STATE_CLASS: Record<StageState, string> = {
  done: 'bg-slate-200 text-ink-700',
  current: 'bg-ink-800 text-paper shadow-card',
  skipped: 'border border-dashed border-slate-300 bg-paper text-slate-400',
  stopped: 'bg-red-050 text-red-700 ring-1 ring-inset ring-red-100',
  failed: 'bg-red-050 text-red-700 ring-1 ring-inset ring-red-100',
  upcoming: 'bg-slate-100 text-slate-400',
};

const STATE_ICON: Partial<Record<StageState, LucideIcon>> = { done: Check, skipped: Minus, stopped: CircleSlash, failed: TriangleExclamationPoint };

/**
 * The case pipeline as a horizontal stepper. Each stage's state is also given
 * as text ("Decision: done"), so it is never colour alone.
 */
export function Stepper({ stages, label = 'Case progress' }: { stages: { key: string; label: string; state: StageState }[]; label?: string }) {
  return (
    <ol aria-label={label} className="flex gap-1.5 overflow-x-auto pb-1" data-testid="pipeline">
      {stages.map((s) => {
        const Icon = STATE_ICON[s.state];
        return (
          <li
            key={s.key}
            data-state={s.state}
            aria-current={s.state === 'current' ? 'step' : undefined}
            className={`relative flex min-w-[104px] flex-1 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-[11.5px] font-semibold ${STATE_CLASS[s.state]}`}
          >
            {Icon && <Icon aria-hidden="true" size={13} strokeWidth={2.5} className="shrink-0" />}
            {s.state === 'current' && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" />}
            <span>{s.label}</span>
            <span className="sr-only">: {STAGE_STATE_LABEL[s.state]}</span>
          </li>
        );
      })}
    </ol>
  );
}
