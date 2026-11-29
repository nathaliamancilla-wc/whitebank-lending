'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Callout } from '@/components/ui/callout';
import { Field, Textarea } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { type ApprovalBlock, approvalBlockNote, DECLINE_REASON_OPTIONS } from '@/lib/cases';
import { ActionButton } from './action-button';

const DECLINE_CODES = DECLINE_REASON_OPTIONS.map((o) => o.code) as [string, ...string[]];

/** What the decline needs before its button is enabled: a code and a reason (A-52, A-72). The API checks both again. */
const declineSchema = z.object({
  reasonCode: z.enum(DECLINE_CODES),
  reason: z.string().refine((s) => s.trim() !== '').refine((s) => [...s.trim()].length <= 500),
});
type DeclineValues = { reasonCode: string; reason: string };

/**
 * The approver's Approve and Decline (referral-approval spec, U1, V4). Approve
 * is hidden with a note when the API would refuse it for this approver; any
 * approver may decline, with a reason code and a reason (A-51, A-52, A-72).
 * Each opens a confirm dialog.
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
  const codeLabelId = useId();
  const { control, register } = useForm<DeclineValues>({ resolver: zodResolver(declineSchema), defaultValues: { reasonCode: '', reason: '' } });
  const values = useWatch({ control }) as DeclineValues;
  const ready = declineSchema.safeParse(values).success;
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
      <Field label="Decline reason" labelId={codeLabelId}>
        <Controller
          control={control}
          name="reasonCode"
          render={({ field }) => (
            <Select
              labelledBy={codeLabelId}
              placeholder="Choose a reason"
              value={field.value}
              onChange={field.onChange}
              options={DECLINE_REASON_OPTIONS.map((o) => ({ value: o.code, label: o.label }))}
            />
          )}
        />
      </Field>
      <Field label="Reason for declining">
        <Textarea maxLength={500} rows={2} {...register('reason')} />
      </Field>
      <ActionButton
        caseId={caseId}
        action="referral/decline"
        label="Decline"
        variant="danger"
        disabled={!ready}
        body={{ reasonCode: values.reasonCode, reason: values.reason }}
        title="Decline this loan?"
        description={<p>The case is declined and closed, with your reason. This cannot be undone.</p>}
        success="Loan declined."
      />
    </div>
  );
}
