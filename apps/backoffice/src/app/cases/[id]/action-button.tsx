'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { postCaseAction } from './case-action';

/**
 * A consequential case action: the button opens a confirm dialog (U1), and
 * only confirming sends the request. The button is disabled while the request
 * is in flight (ADR-003 R7, a convenience only), then the page re-reads the
 * case from the API.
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
}: {
  caseId: string;
  action: string;
  label: string;
  title: string;
  description: React.ReactNode;
  body?: object;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    const message = await postCaseAction(caseId, action, body);
    setBusy(false);
    setOpen(false);
    if (message) setError(message);
    else router.refresh();
  }

  const style =
    variant === 'primary'
      ? 'bg-slate-900 text-white hover:bg-slate-700'
      : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50';
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={() => setOpen(true)} disabled={disabled || busy} className={`self-start rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60 ${style}`}>
        {label}
      </button>
      {open && (
        <ConfirmDialog title={title} confirmLabel={label} busy={busy} onConfirm={confirm} onCancel={() => setOpen(false)}>
          {description}
        </ConfirmDialog>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
