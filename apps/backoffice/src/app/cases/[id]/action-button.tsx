'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import type { CaseStatus } from '@/lib/cases';
import { postCaseAction } from './case-action';

/**
 * A consequential case action: the button opens a confirm dialog (U1), and
 * only confirming sends the request. The button is disabled while the request
 * is in flight (ADR-003 R7, a convenience only), then the page re-reads the
 * case from the API and a short confirmation is shown. The API can accept an
 * action whose case ends in a failure status (booking: X2); those statuses,
 * listed in `failures`, show an error instead of the success message
 * (staff-console, "Action confirmations match the outcome"; design D15).
 */
export function ActionButton({
  caseId,
  action,
  label,
  title,
  description,
  body,
  disabled,
  variant = 'primary',
  success,
  failures,
}: {
  caseId: string;
  action: string;
  label: string;
  title: string;
  description: React.ReactNode;
  body?: object;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  /** The confirmation shown after the API accepts the action. */
  success?: string;
  /** Statuses the accepted action can end in that are not success, each with the error to show. */
  failures?: Partial<Record<CaseStatus, string>>;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    const result = await postCaseAction(caseId, action, body);
    setBusy(false);
    setOpen(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    const failure = result.status ? failures?.[result.status] : undefined;
    if (failure) toast.error(failure);
    else toast.success(success ?? `${label}: done.`);
    router.refresh();
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant={variant} onClick={() => setOpen(true)} disabled={disabled || busy} loading={busy}>
        {label}
      </Button>
      {open && (
        <ConfirmDialog title={title} confirmLabel={label} busy={busy} danger={variant === 'danger'} onConfirm={confirm} onCancel={() => setOpen(false)}>
          {description}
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
