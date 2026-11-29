'use client';

import { useState } from 'react';
import { Callout } from '@/components/ui/callout';
import { Field, Textarea } from '@/components/ui/field';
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
    <div className="flex flex-col gap-4 border-t border-ink-800/8 pt-4" data-testid="approval-actions">
      <h3 className="text-[15px] font-bold text-ink-800">Your decision</h3>
      {block ? (
        <div data-testid="approval-blocked">
          <Callout tone="bad">{approvalBlockNote(block, authorityCentavos)}</Callout>
        </div>
      ) : (
        <ActionButton
          caseId={caseId}
          action="referral/approval"
          label="Approve"
          title="Approve this loan?"
          description={<p>{terms}. The case moves to Approved and becomes an offer for the borrower.</p>}
          success="Loan approved. It is now an offer for the borrower."
        />
      )}
      <Field label="Reason for declining">
        <Textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} rows={2} />
      </Field>
      <ActionButton
        caseId={caseId}
        action="referral/decline"
        label="Decline"
        variant="danger"
        disabled={reason.trim() === ''}
        body={{ reason }}
        title="Decline this loan?"
        description={<p>The case is declined and closed, with your reason. This cannot be undone.</p>}
        success="Loan declined."
      />
    </div>
  );
}
