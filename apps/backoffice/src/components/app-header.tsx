import { ROLE_LABEL, type StaffUser } from '@/lib/session';
import { SignOutButton } from './sign-out-button';

/** Session-aware header: who is signed in, in which role, and a way out. */
export function AppHeader({ user }: { user: Pick<StaffUser, 'displayName' | 'role'> }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">WhiteBank Lending</p>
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
