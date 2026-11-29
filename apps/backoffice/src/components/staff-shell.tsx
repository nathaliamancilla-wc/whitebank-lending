import { unstable_rethrow } from 'next/navigation';
import { serverApiFetch } from '@/lib/server-api';
import type { StaffUser } from '@/lib/session';
import { ShellFrame } from './shell/shell-frame';

/**
 * Signed-in pages: who is signed in, the role's menu, and the count on the
 * role's own queue (design D5). A 401 from /auth/me redirects to sign-in
 * (expired). The count is best effort: if the queue cannot be read, the menu
 * shows no count and the page carries on (staff-console spec, U2).
 */
export async function StaffShell({ children }: { children: React.ReactNode }) {
  const res = await serverApiFetch('/auth/me');
  if (!res.ok) throw new Error(`Could not load the signed-in user (${res.status}).`);
  const user = (await res.json()) as StaffUser;

  let queueCount: number | null = null;
  // The testing account has no queue, so no count (A-68).
  if (user.landingQueue) try {
    const queue = await serverApiFetch(`/queues/${user.landingQueue}`);
    if (queue.ok) {
      const { count } = (await queue.json()) as { count?: unknown };
      if (typeof count === 'number' && Number.isSafeInteger(count)) queueCount = count;
    }
  } catch (err) {
    unstable_rethrow(err); // a redirect (expired session) still redirects
  }

  return (
    <ShellFrame user={{ displayName: user.displayName, role: user.role }} queueCount={queueCount}>
      {children}
    </ShellFrame>
  );
}
