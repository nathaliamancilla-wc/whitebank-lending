'use client';

import { KeyRound, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Pill } from '@/components/ui/pill';
import { DEMO_ACCOUNTS } from '@/lib/demo-accounts';
import { ROLE_LABEL } from '@/lib/session';
import { SignInForm } from './sign-in-form';

/**
 * The form, and a small "Demo accounts" button that opens the labelled demo
 * accounts (R1) in a dialog. Choosing an account fills in its username and, when
 * the console has DEMO_PASSWORD, the demo password, which this dialog already
 * shows (A-81).
 */
export function SignInPanel({ disabled, expired, demoPassword }: { disabled: boolean; expired: boolean; demoPassword: string | undefined }) {
  const [prefill, setPrefill] = useState<{ username: string; password?: string; nonce: number }>();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <SignInForm disabled={disabled} expired={expired} prefill={prefill} />
      <div className="flex justify-center">
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)} icon={<KeyRound aria-hidden="true" size={14} />}>
          Demo accounts
        </Button>
      </div>
      {open && (
        <Modal
          title="Demo accounts"
          onCancel={close}
          footer={
            <Button variant="secondary" onClick={close} icon={<X aria-hidden="true" size={14} />}>
              Close
            </Button>
          }
        >
          <section aria-labelledby="demo-accounts" className="flex flex-col gap-3 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <h3 id="demo-accounts" className="text-[13px] font-bold text-gold-700">
                Demo only · synthetic data
              </h3>
              <Pill tone="warn">Not real people</Pill>
            </div>
            <p className="text-slate-600">
              Choose an account to fill in its username and the demo password. All share the demo password{' '}
              {demoPassword ? (
                <code className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-ink-800" data-testid="demo-password">{demoPassword}</code>
              ) : (
                <em>(DEMO_PASSWORD is not set)</em>
              )}
              .
            </p>
            <ul className="grid gap-1.5">
              {DEMO_ACCOUNTS.filter((a) => !a.testing).map((a) => (
                <li key={a.username}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setPrefill((p) => ({ username: a.username, password: demoPassword, nonce: (p?.nonce ?? 0) + 1 }));
                      close();
                    }}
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
            <h4 className="mt-1 text-xs font-bold text-slate-500">Testing account</h4>
            <ul className="grid gap-1.5" aria-label="Testing account">
              {DEMO_ACCOUNTS.filter((a) => a.testing).map((a) => (
                <li key={a.username}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setPrefill((p) => ({ username: a.username, password: demoPassword, nonce: (p?.nonce ?? 0) + 1 }));
                      close();
                    }}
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
        </Modal>
      )}
    </>
  );
}
