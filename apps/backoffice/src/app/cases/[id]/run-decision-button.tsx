'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

/**
 * Re-runs the automated decision on a case still in Submitted (A-24). Like
 * every consequential action it asks first (U1); cancelling sends nothing. The
 * API decides who may and when.
 */
export function RunDecisionButton({ caseId }: { caseId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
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
      toast.success('Decision made. The case shows its outcome.');
      router.refresh();
    } catch {
      setError(SERVICE_UNAVAILABLE);
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button onClick={() => setOpen(true)} loading={busy}>
        {busy ? 'Deciding…' : 'Run decision'}
      </Button>
      {open && (
        <ConfirmDialog title="Run the automated decision?" confirmLabel="Run decision" busy={busy} onConfirm={run} onCancel={() => setOpen(false)}>
          <p>The rules and the scorecard decide this application now, from the bureau, KYC/AML and core banking data. The outcome is stored and cannot be run again.</p>
        </ConfirmDialog>
      )}
      {error && (
        <p role="alert" className="rounded-field border border-red-100 bg-red-050 px-3 py-2 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
