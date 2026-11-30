import { Menu } from 'lucide-react';
import type { BellState } from '@/lib/notifications';
import { ROLE_LABEL, type StaffUser } from '@/lib/session';
import { SignOutButton } from '../sign-out-button';
import { Avatar } from '../ui/avatar';
import { NotificationBell } from './notification-bell';

/**
 * The top bar: the menu button on narrow screens, and who is signed in, in
 * which role, with a way out. Name, role and Sign out are always visible,
 * never behind a menu (staff-auth R1).
 */
export function Topbar({ user, onMenu, waiting = null }: { user: Pick<StaffUser, 'displayName' | 'role'>; onMenu?: () => void; waiting?: BellState }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-ink-800/10 bg-paper/95 px-4 backdrop-blur sm:px-6">
      {onMenu && (
        <button type="button" onClick={onMenu} aria-label="Open the menu" className="grid h-9 w-9 place-items-center rounded-xl text-ink-800 hover:bg-slate-100 lg:hidden">
          <Menu aria-hidden="true" size={20} />
        </button>
      )}
      <div className="ml-auto flex items-center gap-3">
        {/* The bell sits beside the name; the testing account has no queue, so none (A-84). */}
        {waiting !== null && <NotificationBell work={waiting} />}
        <Avatar name={user.displayName} size="md" />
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
