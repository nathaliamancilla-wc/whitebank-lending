'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import type { CaseStatus } from '@/lib/cases';
import { postCaseAction } from './case-action';

/** An accepted action whose case is not in the promised outcome, with no specific message. */
export const NOT_REACHED = 'The action was recorded, but the case did not reach the expected outcome. Check its status.';

/**
 * A consequential case action: the button opens a confirm dialog (U1), and
 * only confirming sends the request. The button is disabled while the request
 * is in flight (ADR-003 R7, a convenience only), then the page re-reads the
 * case from the API and a short confirmation is shown. The API can accept an
 * action whose case ends in a failure status (booking: X2). With
 * `succeedsWith`, success shows only when the returned case is in one of those
 * statuses; anything else shows its `failures` message or a generic error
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
  succeedsWith,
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
  /** The statuses that mean the action reached its outcome (an allow-list). Omitted: any accepted answer is success. */
  succeedsWith?: readonly CaseStatus[];
  /** The error to show for each known status that is not success. */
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
    const reached = !succeedsWith || (result.status !== null && succeedsWith.includes(result.status));
    if (reached) toast.success(success ?? `${label}: done.`);
    else toast.error((result.status && failures?.[result.status]) || NOT_REACHED);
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
