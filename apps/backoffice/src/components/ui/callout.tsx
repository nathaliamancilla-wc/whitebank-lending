import { CircleCheck, CircleX, Info, type LucideIcon, TriangleExclamationPoint } from 'lucide-react';
import type { Tone } from '@/lib/status-tone';

const TONE_CLASS: Record<Tone, string> = {
  ok: 'border-green-100 bg-green-050 text-ink-800 [&_svg]:text-green-700',
  warn: 'border-gold-200 bg-gold-050 text-ink-800 [&_svg]:text-gold-700',
  bad: 'border-red-100 bg-red-050 text-ink-800 [&_svg]:text-red-700',
  info: 'border-blue-100 bg-blue-050 text-ink-800 [&_svg]:text-blue-700',
  neutral: 'border-ink-800/10 bg-slate-050 text-ink-800 [&_svg]:text-slate-500',
};

const TONE_ICON: Record<Tone, LucideIcon> = { ok: CircleCheck, warn: TriangleExclamationPoint, bad: CircleX, info: Info, neutral: Info };

/** A coloured note with an icon: outcomes, warnings, explanations. */
export function Callout({
  tone,
  title,
  children,
  icon,
  className = '',
  'data-testid': testId,
}: {
  tone: Tone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
  'data-testid'?: string;
}) {
  const Icon = icon ?? TONE_ICON[tone];
  return (
    <div className={`flex gap-3 rounded-card border px-4 py-3 text-[13.5px] ${TONE_CLASS[tone]} ${className}`} data-testid={testId} data-tone={tone}>
      <Icon aria-hidden="true" size={18} strokeWidth={2} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className={title ? 'mt-0.5 text-slate-600' : 'text-slate-600'}>{children}</div>}
      </div>
    </div>
  );
}
