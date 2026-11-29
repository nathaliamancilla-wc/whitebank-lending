import type { LucideIcon } from 'lucide-react';

/** An empty state: an icon, one line, and optionally a hint and a primary action. */
export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-lav text-ink-700">
        <Icon aria-hidden="true" size={22} strokeWidth={2} />
      </span>
      <p className="mt-1 font-semibold text-ink-800">{title}</p>
      {children && <p className="max-w-sm text-[13px] text-slate-500">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
