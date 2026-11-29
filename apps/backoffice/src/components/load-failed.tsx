import { ServerCrash } from 'lucide-react';
import Link from 'next/link';
import { buttonClass } from './ui/button';

/**
 * A page that could not be loaded (staff-console spec, U2): a plain message,
 * the request ID when one is known, and a way back. Never the error's own
 * text, a stack trace, or anything from the response body (non-negotiable 15).
 */
export function LoadFailed({ what, requestId, reference }: { what: string; requestId?: string | null; reference?: string }) {
  return (
    <div className="mx-auto mt-6 flex max-w-lg flex-col items-center gap-3 rounded-card border border-ink-800/10 bg-paper px-6 py-10 text-center shadow-card" data-testid="load-failed">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-red-050 text-red-700">
        <ServerCrash aria-hidden="true" size={22} />
      </span>
      <h1 className="font-display text-xl font-extrabold text-ink-800">{what} could not be loaded</h1>
      <p className="text-[13.5px] text-slate-600">Something went wrong on our side. Try again in a moment. If it keeps happening, give support the reference below.</p>
      {requestId && (
        <p className="text-[13px] text-slate-500">
          Request ID <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-ink-800" data-testid="request-id">{requestId}</span>
        </p>
      )}
      {reference && (
        <p className="text-[13px] text-slate-500">
          Reference <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-ink-800">{reference}</span>
        </p>
      )}
      <Link href="/" className={buttonClass('primary', 'md', 'mt-2')}>
        Back to my work
      </Link>
    </div>
  );
}
