import type { ApiHealth } from '@/lib/api';
import { DEMO_ACCOUNTS } from '@/lib/demo-accounts';
import { ROLE_LABEL } from '@/lib/session';
import { SignInForm } from './sign-in-form';

export interface SignInViewProps {
  health: ApiHealth;
  /** From the console's own server-side DEMO_PASSWORD; never sent by the API. */
  demoPassword: string | undefined;
  expired: boolean;
}

/** The public sign-in page: reachability (P1), the form, and the labelled demo accounts. */
export function SignInView({ health, demoPassword, expired }: SignInViewProps) {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">WhiteBank Lending · MVP</p>
        <h1 className="mt-2 text-3xl font-bold">Staff sign-in</h1>
      </div>

      <section aria-label="System status" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
        {health.reachable ? (
          <p className="font-medium text-emerald-700">API reachable · status {health.status}</p>
        ) : (
          <p className="font-medium text-red-700">API unreachable · {health.reason}</p>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <SignInForm disabled={!health.reachable} expired={expired} />
      </section>

      <section aria-labelledby="demo-accounts" className="rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-5 text-sm">
        <h2 id="demo-accounts" className="font-semibold text-amber-900">
          Demo only · synthetic data
        </h2>
        <p className="mt-1 text-amber-900/80">
          These seeded accounts are not real people. All share the demo password{' '}
          {demoPassword ? (
            <code className="rounded bg-white px-1 font-mono">{demoPassword}</code>
          ) : (
            <em>(DEMO_PASSWORD is not set)</em>
          )}
          .
        </p>
        <ul className="mt-3 divide-y divide-amber-200">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.username} className="flex items-baseline justify-between gap-3 py-1.5">
              <code className="font-mono text-slate-900">{a.username}</code>
              <span className="text-right text-slate-600">
                {a.displayName} · {ROLE_LABEL[a.role]}
                {a.note ? ` · ${a.note}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
