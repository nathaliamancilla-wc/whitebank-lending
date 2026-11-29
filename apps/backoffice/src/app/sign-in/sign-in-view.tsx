import { CircleCheck, CircleX, Gavel, Landmark, ShieldCheck } from 'lucide-react';
import { APP_NAME, APP_OWNER, BrandMark } from '@/components/shell/brand-mark';
import { Pill } from '@/components/ui/pill';
import type { ApiHealth } from '@/lib/api';
import { SignInPanel } from './sign-in-panel';

export interface SignInViewProps {
  health: ApiHealth;
  /** From the console's own server-side DEMO_PASSWORD; never sent by the API. */
  demoPassword: string | undefined;
  expired: boolean;
}

const POINTS = [
  { icon: ShieldCheck, text: 'Automated, explainable credit decisions with reason codes' },
  { icon: Gavel, text: 'Referral review with approval authority and segregation of duties' },
  { icon: Landmark, text: 'Maker-checker booking and disbursement into the core' },
];

/** The public sign-in page: reachability (P1), the form, and the labelled demo accounts. */
export function SignInView({ health, demoPassword, expired }: SignInViewProps) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="bg-sidebar hidden flex-col justify-between px-12 py-12 text-paper lg:flex">
        <div className="flex items-center gap-3">
          <BrandMark className="h-[22px] w-10 text-paper" />
          <span className="flex flex-col leading-tight">
            <span className="text-lg font-extrabold">{APP_NAME}</span>
            <span className="text-[13px] text-paper/60">{APP_OWNER}</span>
          </span>
        </div>
        <div className="max-w-md">
          <p className="font-display text-[40px] font-extrabold leading-[1.05] tracking-tight">From application to booked loan, in one console.</p>
          <ul className="mt-8 flex flex-col gap-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-[14px] text-paper/80">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-paper/10 text-gold-500">
                  <Icon aria-hidden="true" size={17} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-paper/45">Staff console MVP. Synthetic data only; external services are simulated.</p>
      </aside>

      <div className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="flex w-full max-w-[460px] flex-col gap-5">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink-800 text-paper">
              <BrandMark className="h-[14px] w-6" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-extrabold text-ink-800">{APP_NAME}</span>
              <span className="text-xs text-slate-500">{APP_OWNER}</span>
            </span>
          </div>
          <div>
            <h1 className="font-display text-[32px] font-extrabold tracking-tight text-ink-800">Staff sign-in</h1>
            <p className="mt-1 text-[14px] text-slate-600">Sign in with your staff account to see your work queue.</p>
          </div>

          <section aria-label="System status">
            {health.reachable ? (
              <Pill tone="ok">
                <CircleCheck aria-hidden="true" size={13} className="mr-1" />
                {`API reachable · status ${health.status}`}
              </Pill>
            ) : (
              <Pill tone="bad">
                <CircleX aria-hidden="true" size={13} className="mr-1" />
                {`API unreachable · ${health.reason}`}
              </Pill>
            )}
          </section>

          <div className="rounded-card border border-ink-800/10 bg-paper p-6 shadow-card">
            <div className="flex flex-col gap-6">
              <SignInPanel disabled={!health.reachable} expired={expired} demoPassword={demoPassword} />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

