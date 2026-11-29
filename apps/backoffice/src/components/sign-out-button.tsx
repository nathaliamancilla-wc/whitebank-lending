'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';
import { Button } from './ui/button';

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
    <div className="relative flex items-center">
      <Button variant="secondary" size="sm" onClick={signOut} disabled={busy} icon={<LogOut aria-hidden="true" size={14} />}>
        Sign out
      </Button>
      {error && (
        <p role="alert" className="absolute right-0 top-full z-40 mt-2 w-72 rounded-field border border-red-100 bg-red-050 px-3 py-2 text-xs font-medium text-red-700 shadow-lift">
          {error}
        </p>
      )}
    </div>
  );
}
