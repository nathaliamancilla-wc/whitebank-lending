'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useState } from 'react';
import type { BellState } from '@/lib/notifications';
import type { StaffUser } from '@/lib/session';
import { Drawer } from '../ui/drawer';
import { ToastProvider } from '../ui/toast';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';

/**
 * The signed-in layout (refresh-backoffice-ui design D5): the sidebar (one
 * element; off-canvas below `lg`), the top bar, and the page. Holds the
 * current path and the mobile menu state; the data comes from StaffShell.
 */
export function ShellFrame({
  user,
  queueCount,
  waiting = null,
  children,
}: {
  user: Pick<StaffUser, 'displayName' | 'role'>;
  queueCount: number | null;
  waiting?: BellState;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? '/';
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  return (
    <ToastProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-paper focus:px-3 focus:py-2 focus:text-ink-800">
        Skip to content
      </a>
      <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
        <Drawer open={menuOpen} onClose={closeMenu} label="Menu">
          <Sidebar user={user} currentPath={pathname} queueCount={queueCount} onNavigate={closeMenu} />
        </Drawer>
        <div className="flex min-h-screen min-w-0 flex-col">
          <Topbar user={user} onMenu={() => setMenuOpen(true)} waiting={waiting} />
          <main id="main" className="w-full min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-8 2xl:px-10">
            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
