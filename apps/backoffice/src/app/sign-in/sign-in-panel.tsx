'use client';

import { UserRound } from 'lucide-react';
import { useState } from 'react';
import { Pill } from '@/components/ui/pill';
import { DEMO_ACCOUNTS } from '@/lib/demo-accounts';
import { ROLE_LABEL } from '@/lib/session';
import { SignInForm } from './sign-in-form';

/**
 * The form and the labelled demo accounts (R1). Clicking a demo account puts
 * its username in the form; the password is shown, never filled in for you.
 */
export function SignInPanel({ disabled, expired, demoPassword }: { disabled: boolean; expired: boolean; demoPassword: string | undefined }) {
  const [prefill, setPrefill] = useState<{ username: string; nonce: number }>();
  return (
    <>
      <SignInForm disabled={disabled} expired={expired} prefill={prefill} />
      <section aria-labelledby="demo-accounts" className="rounded-card border-[1.5px] border-dashed border-gold-200 bg-gold-050 p-4 text-[13px]">
        <div className="flex items-center justify-between gap-2">
          <h2 id="demo-accounts" className="text-[13px] font-bold text-gold-700">
            Demo only · synthetic data
          </h2>
          <Pill tone="warn">Not real people</Pill>
        </div>
        <p className="mt-1 text-slate-600">
          Choose an account to fill in its username. All share the demo password{' '}
          {demoPassword ? (
            <code className="rounded-md bg-paper px-1.5 py-0.5 font-mono text-ink-800" data-testid="demo-password">{demoPassword}</code>
          ) : (
            <em>(DEMO_PASSWORD is not set)</em>
          )}
          .
        </p>
        <ul className="mt-3 grid gap-1.5">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.username}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setPrefill((p) => ({ username: a.username, nonce: (p?.nonce ?? 0) + 1 }))}
                className="flex w-full items-center gap-2.5 rounded-field border border-ink-800/8 bg-paper px-3 py-2 text-left hover:border-gold-500 disabled:opacity-50"
              >
                <UserRound aria-hidden="true" size={16} className="shrink-0 text-slate-500" />
                <span className="flex min-w-0 flex-col leading-tight">
                  <code className="font-mono text-xs text-ink-800">{a.username}</code>
                  <span className="text-xs text-slate-500">
                    {a.displayName} · {ROLE_LABEL[a.role]}
                    {a.note ? ` · ${a.note}` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
