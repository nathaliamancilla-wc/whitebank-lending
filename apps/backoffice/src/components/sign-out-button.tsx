'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

/**
 * Ends the session at the API (which clears the HttpOnly cookie) and only then
 * leaves the page. Any answer other than 204 keeps the user here with an error,
 * so the console never pretends a sign-out worked.
 */
export function SignOutButton() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/sign-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (res.status === 204) {
        router.replace('/sign-in');
        router.refresh();
        return;
      }
      setError(`Sign-out failed. ${await errorMessageFrom(res)}`);
    } catch {
      setError(`Sign-out failed. ${SERVICE_UNAVAILABLE}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={signOut}
        disabled={busy}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:opacity-60"
      >
        Sign out
      </button>
    </div>
  );
}
