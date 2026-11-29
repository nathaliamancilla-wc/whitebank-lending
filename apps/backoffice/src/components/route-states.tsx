'use client';

import { RefreshCw, ServerCrash } from 'lucide-react';
import Link from 'next/link';
import { Button, buttonClass } from './ui/button';
import { TableSkeleton } from './ui/data-table';

/**
 * The last-resort error screen for a route (design D9). It shows a plain
 * message and the error's digest as a reference, never the error's message or
 * stack, and logs nothing (non-negotiable 13).
 */
export function RouteError({ error, retry, what }: { error: unknown; retry: () => void; what: string }) {
  const digest = error instanceof Error && 'digest' in error && typeof error.digest === 'string' ? error.digest : null;
  return (
    <div className="mx-auto mt-6 flex max-w-lg flex-col items-center gap-3 rounded-card border border-ink-800/10 bg-paper px-6 py-10 text-center shadow-card" data-testid="route-error">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-red-050 text-red-700">
        <ServerCrash aria-hidden="true" size={22} />
      </span>
      <h1 className="font-display text-xl font-extrabold text-ink-800">{what} could not be loaded</h1>
      <p className="text-[13.5px] text-slate-600">Something went wrong on our side. Try again; if it keeps happening, give support the reference below.</p>
      {digest && (
        <p className="text-[13px] text-slate-500">
          Reference <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-ink-800">{digest}</span>
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <Button variant="secondary" onClick={retry} icon={<RefreshCw aria-hidden="true" size={15} />}>
          Try again
        </Button>
        <Link href="/" className={buttonClass('primary', 'md')}>
          Back to my work
        </Link>
      </div>
    </div>
  );
}

/** A loading placeholder in the page layout: header, KPI row and a table. */
export function PageSkeleton({ kpis = true }: { kpis?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading" data-testid="page-skeleton">
      <div className="mb-6 flex items-center gap-4">
        <span className="h-12 w-12 animate-pulse rounded-2xl bg-slate-100" />
        <div className="flex flex-col gap-2">
          <span className="h-7 w-56 animate-pulse rounded-lg bg-slate-100" />
          <span className="h-4 w-80 animate-pulse rounded bg-slate-100" />
        </div>
      </div>
      {kpis && (
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className="h-[88px] animate-pulse rounded-card bg-paper shadow-card" />
          ))}
        </div>
      )}
      <div className="rounded-card bg-paper shadow-card">
        <TableSkeleton />
      </div>
    </div>
  );
}
