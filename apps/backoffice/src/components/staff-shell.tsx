import { unstable_rethrow } from 'next/navigation';
import { serverApiFetch } from '@/lib/server-api';
import { type BellState, waitingWorkFor } from '@/lib/notifications';
import type { StaffUser } from '@/lib/session';
import { ShellFrame } from './shell/shell-frame';

/**
 * Signed-in pages: who is signed in, the role's menu, and the count on the
 * role's own queue (design D5), and the top bar's bell of work waiting for
 * the user, from the same queue reply (add-audit-log-and-alerts D5). A 401 from /auth/me redirects to sign-in
 * (expired). The count is best effort: if the queue cannot be read, the menu
 * shows no count and the page carries on (staff-console spec, U2).
 */
export async function StaffShell({ children }: { children: React.ReactNode }) {
  const res = await serverApiFetch('/auth/me');
  if (!res.ok) throw new Error(`Could not load the signed-in user (${res.status}).`);
  const user = (await res.json()) as StaffUser;

  let queueCount: number | null = null;
  // The bell (A-84): the testing account has no queue, so no bell; a queue that cannot be read is "unavailable".
  let waiting: BellState = user.landingQueue ? 'unavailable' : null;
  // The testing account has no queue, so no count (A-68).
  if (user.landingQueue) try {
    const queue = await serverApiFetch(`/queues/${user.landingQueue}`);
    if (queue.ok) {
      const { count, items } = (await queue.json()) as { count?: unknown; items?: unknown };
      if (typeof count === 'number' && Number.isSafeInteger(count)) queueCount = count;
      if (Array.isArray(items)) waiting = waitingWorkFor(user, user.landingQueue, items);
    }
  } catch (err) {
    unstable_rethrow(err); // a redirect (expired session) still redirects
  }

  return (
    <ShellFrame user={{ displayName: user.displayName, role: user.role }} queueCount={queueCount} waiting={waiting}>
      {children}
    </ShellFrame>
  );
}
