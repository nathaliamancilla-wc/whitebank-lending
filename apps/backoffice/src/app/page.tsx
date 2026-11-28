import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { landingPathFor, SESSION_COOKIE, type StaffUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Home routes by session: a signed-in user goes to their role's queue, anyone else to sign-in. */
export default async function Home(): Promise<never> {
  const sessionToken = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionToken) redirect('/sign-in');

  // A 401 (expired or removed) redirects to /sign-in?expired=1 inside apiFetch.
  const res = await apiFetch('/auth/me', { sessionToken });
  if (!res.ok) redirect('/sign-in');
  const user = (await res.json()) as StaffUser;
  redirect(landingPathFor(user.role));
}
