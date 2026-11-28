'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

/** Re-runs the automated decision on a case still in Submitted (A-24). The API decides who may and when. */
export function RunDecisionButton({ caseId }: { caseId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}/decision`, { method: 'POST' });
      if (!res.ok) {
        setError(await errorMessageFrom(res));
        return;
      }
      router.refresh();
    } catch {
      setError(SERVICE_UNAVAILABLE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="self-start rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
      >
        {busy ? 'Deciding…' : 'Run decision'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
