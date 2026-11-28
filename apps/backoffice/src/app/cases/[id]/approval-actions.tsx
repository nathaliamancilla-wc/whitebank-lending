'use client';

import { useState } from 'react';
import { type ApprovalBlock, approvalBlockNote } from '@/lib/cases';
import { ActionButton } from './action-button';

/**
 * The approver's Approve and Decline (referral-approval spec, U1, V4). Approve
 * is hidden with a note when the API would refuse it for this approver; any
 * approver may decline, with a reason (A-51, A-52). Each opens a confirm dialog.
 */
export function ApprovalActions({
  caseId,
  terms,
  block,
  authorityCentavos,
}: {
  caseId: string;
  terms: string;
  block: ApprovalBlock | null;
  authorityCentavos: number | null;
}) {
  const [reason, setReason] = useState('');
  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 pt-3" data-testid="approval-actions">
      {block ? (
        <p className="rounded-lg bg-slate-50 p-3 text-slate-700" data-testid="approval-blocked">
          {approvalBlockNote(block, authorityCentavos)}
        </p>
      ) : (
        <ActionButton
          caseId={caseId}
          action="referral/approval"
          label="Approve"
          title="Approve this loan?"
          description={<p>{terms}. The case moves to Approved and becomes an offer for the borrower.</p>}
        />
      )}
      <label className="flex flex-col gap-1">
        <span className="font-medium">Reason for declining</span>
        <textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-slate-300 p-2" rows={2} />
      </label>
      <ActionButton
        caseId={caseId}
        action="referral/decline"
        label="Decline"
        variant="secondary"
        disabled={reason.trim() === ''}
        body={{ reason }}
        title="Decline this loan?"
        description={<p>The case is declined and closed, with your reason. This cannot be undone.</p>}
      />
    </div>
  );
}
