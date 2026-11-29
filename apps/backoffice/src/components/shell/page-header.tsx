import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';

export interface Crumb {
  label: string;
  href?: string;
}

/** Breadcrumbs: every part but the last links back; the last is the current page. */
export function Breadcrumbs({ trail }: { trail: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3">
      <ol className="flex flex-wrap items-center gap-1 text-[13px] text-slate-500" data-testid="breadcrumbs">
        {trail.map((c, i) => {
          const last = i === trail.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden="true">/</span>}
              {last ? (
                <span aria-current="page" className="font-semibold text-ink-800">
                  {c.label}
                </span>
              ) : c.href ? (
                <Link href={c.href} className="hover:text-ink-800 hover:underline">
                  {c.label}
                </Link>
              ) : (
                <span>{c.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * A page's header: breadcrumbs, an icon tile, the title in Bricolage
 * Grotesque, a one-line description and the page's actions.
 */
export function PageHeader({
  icon: Icon,
  title,
  description,
  actions,
  trail,
  meta,
}: {
  icon: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  trail: Crumb[];
  meta?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      <Breadcrumbs trail={trail} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <span aria-hidden="true" className="hidden h-12 w-12 shrink-0 place-items-center rounded-2xl border border-ink-800/10 bg-paper text-ink-800 shadow-card sm:grid">
            <Icon size={22} strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-tight text-ink-800 sm:text-[32px]">{title}</h1>
            {description && <p className="mt-1 max-w-[70ch] text-[14.5px] text-slate-600">{description}</p>}
            {meta}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
