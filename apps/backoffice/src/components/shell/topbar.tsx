import { FlaskConical, Menu } from 'lucide-react';
import { initials } from '@/lib/format';
import { ROLE_LABEL, type StaffUser } from '@/lib/session';
import { SignOutButton } from '../sign-out-button';

/**
 * The top bar: the menu button on narrow screens, the demo-data label, and who
 * is signed in, in which role, with a way out. Name, role and Sign out are
 * always visible, never behind a menu (staff-auth R1).
 */
export function Topbar({ user, onMenu }: { user: Pick<StaffUser, 'displayName' | 'role'>; onMenu?: () => void }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-ink-800/10 bg-paper/95 px-4 backdrop-blur sm:px-6">
      {onMenu && (
        <button type="button" onClick={onMenu} aria-label="Open the menu" className="grid h-9 w-9 place-items-center rounded-xl text-ink-800 hover:bg-slate-100 lg:hidden">
          <Menu aria-hidden="true" size={20} />
        </button>
      )}
      <span className="hidden items-center gap-1.5 rounded-full bg-gold-050 px-3 py-1 text-xs font-semibold text-gold-700 ring-1 ring-inset ring-gold-200 sm:inline-flex">
        <FlaskConical aria-hidden="true" size={13} />
        Demo · synthetic data
      </span>
      <div className="ml-auto flex items-center gap-3">
        <span aria-hidden="true" className="hidden h-9 w-9 place-items-center rounded-full bg-lav text-xs font-extrabold text-ink-800 sm:grid">
          {initials(user.displayName)}
        </span>
        <p className="flex flex-col text-right leading-tight sm:text-left">
          <span className="text-[13px] font-semibold text-ink-800" data-testid="display-name">
            {user.displayName}
          </span>
          <span className="text-xs text-slate-500" data-testid="role-label">
            {ROLE_LABEL[user.role]}
          </span>
        </p>
        <SignOutButton />
      </div>
    </header>
  );
}
