import { initials } from '@/lib/format';

const SIZE = {
  xs: 'h-5 w-5 text-[9px] rounded-md',
  sm: 'h-7 w-7 text-[11px] rounded-lg',
  md: 'h-9 w-9 text-xs rounded-full',
  lg: 'h-12 w-12 text-base rounded-2xl',
} as const;

const TONE = {
  lav: 'bg-lav text-ink-800',
  ink: 'bg-ink-700 text-paper ring-1 ring-paper/15',
} as const;

/**
 * A person's initials avatar (synthetic data: no photos). Decorative: the name
 * is always shown next to it, so screen readers skip it.
 */
export function Avatar({ name, size = 'sm', tone = 'lav', className = '' }: { name: string; size?: keyof typeof SIZE; tone?: keyof typeof TONE; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-grid shrink-0 select-none place-items-center font-extrabold ${SIZE[size]} ${TONE[tone]} ${className}`} data-testid="avatar">
      {initials(name)}
    </span>
  );
}

/** An avatar followed by the name (and an optional second line). */
export function Person({ name, sub, size = 'sm' }: { name: string; sub?: React.ReactNode; size?: keyof typeof SIZE }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} size={size} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-ink-800">{name}</span>
        {sub && <span className="truncate text-xs text-slate-500">{sub}</span>}
      </span>
    </span>
  );
}
