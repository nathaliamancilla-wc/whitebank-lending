import type { LucideIcon } from 'lucide-react';

const ICON_TONE = {
  ink: 'bg-lav text-ink-800',
  gold: 'bg-gold-100 text-gold-700',
  green: 'bg-green-050 text-green-700',
  red: 'bg-red-050 text-red-700',
  blue: 'bg-blue-050 text-blue-700',
} as const;

/** A KPI tile: icon, label, a big number (Bricolage 800) and an optional line under it. */
export function KpiTile({
  icon: Icon,
  label,
  value,
  sub,
  tone = 'ink',
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: keyof typeof ICON_TONE;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-card border border-ink-800/10 bg-paper px-4 py-4 shadow-card" data-testid="kpi-tile">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${ICON_TONE[tone]}`}>
        <Icon aria-hidden="true" size={20} strokeWidth={2} />
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-slate-500">{label}</p>
        <p className="mt-0.5 truncate font-display text-[26px] font-extrabold leading-tight tracking-tight text-ink-800 tabular-nums">{value}</p>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
    </div>
  );
}
