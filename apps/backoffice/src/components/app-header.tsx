import Link from 'next/link';
import { ROLE_LABEL, type StaffUser } from '@/lib/session';
import { SignOutButton } from './sign-out-button';

/**
 * Session-aware header: who is signed in, in which role, and a way out. Loan
 * officers also get their application links. Hiding links is a convenience
 * only; the API refuses other roles (ADR-002 R8).
 */
export function AppHeader({ user }: { user: Pick<StaffUser, 'displayName' | 'role'> }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">WhiteBank Lending</p>
          {user.role === 'LOAN_OFFICER' && (
            <nav aria-label="Applications" className="flex gap-3 text-sm">
              <Link href="/queues/referrals" className="text-slate-700 hover:underline">
                Referrals
              </Link>
              <Link href="/cases" className="text-slate-700 hover:underline">
                My applications
              </Link>
              <Link href="/cases/new" className="font-semibold text-slate-900 hover:underline">
                New application
              </Link>
            </nav>
          )}
          <Link href="/simulators" className="text-sm text-amber-800 hover:underline">
            Simulator controls
          </Link>
        </div>
        <div className="flex items-center gap-4">
          <p className="text-sm">
            <span className="font-semibold" data-testid="display-name">
              {user.displayName}
            </span>
            <span className="text-slate-500"> · </span>
            <span className="text-slate-600" data-testid="role-label">
              {ROLE_LABEL[user.role]}
            </span>
          </p>
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
