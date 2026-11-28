import { AppHeader } from '@/components/app-header';
import { serverApiFetch } from '@/lib/server-api';
import type { StaffUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Every queue page shows who is signed in. A 401 from /auth/me redirects to sign-in (expired). */
export default async function QueuesLayout({ children }: { children: React.ReactNode }) {
  const res = await serverApiFetch('/auth/me');
  if (!res.ok) throw new Error(`Could not load the signed-in user (${res.status}).`);
  const user = (await res.json()) as StaffUser;

  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto max-w-4xl px-4 py-8">{children}</main>
    </>
  );
}
