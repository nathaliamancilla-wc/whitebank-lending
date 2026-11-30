'use client';

import { useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Callout } from '@/components/ui/callout';
import { Field, RadioCard, Textarea } from '@/components/ui/field';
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

/** The sentence every final decision's dialog ends with (polish-case-ui D3). */
export const FINAL_DECISION = 'This decision is final and cannot be edited.';

/**
 * The approver's decision (referral-approval spec, U1, V4; polish-case-ui D1):
 * a choice of Approve or Decline, nothing chosen at first, then one button for
 * the chosen action that opens a confirm dialog. Decline needs a reason code
 * and a reason (A-51, A-52, A-72). When the API would refuse this approver's
 * approval, Approve is not offered and Decline is the choice (A-82).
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
  const choiceName = useId();
  const codeLabelId = useId();
  const [picked, setChoice] = useState<'APPROVE' | 'DECLINE' | null>(null);
  // A blocked approver can only decline, whatever was picked before a refresh (the API refuses approval anyway).
  const choice = block ? 'DECLINE' : picked;
  const { control, register } = useForm<DeclineValues>({ defaultValues: { reasonCode: '', reason: '' } });
  const values = useWatch({ control }) as DeclineValues;
  const ready = declineSchema.safeParse(values).success;
  const codeLabel = DECLINE_REASON_OPTIONS.find((o) => o.code === values.reasonCode)?.label;

  return (
    <div className="flex flex-col gap-4 border-t border-ink-800/8 pt-4" data-testid="approval-actions">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-[15px] font-bold text-ink-800">Your decision</legend>
        {block && (
          <div data-testid="approval-blocked">
            <Callout tone="bad">{approvalBlockNote(block, authorityCentavos)}</Callout>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {!block && (
            <RadioCard name={choiceName} value="APPROVE" label="Approve" description={terms} checked={choice === 'APPROVE'} onChange={() => setChoice('APPROVE')} />
          )}
          <RadioCard name={choiceName} value="DECLINE" label="Decline" description="Needs a reason code and a reason" checked={choice === 'DECLINE'} onChange={() => setChoice('DECLINE')} />
        </div>
      </fieldset>

      {choice === null && <p className="text-[13px] text-slate-500">Choose approve or decline.</p>}

      {choice === 'APPROVE' && (
        <ActionButton
          caseId={caseId}
          action="referral/approval"
          label="Approve loan"
          title="Approve this loan?"
          description={
            <p>
              {terms}. The case moves to Approved and becomes an offer for the borrower. {FINAL_DECISION}
            </p>
          }
          success="Loan approved. It is now an offer for the borrower."
        />
      )}

      {choice === 'DECLINE' && (
        <div className="flex flex-col gap-4">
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
            label="Decline loan"
            variant="danger"
            disabled={!ready}
            body={{ reasonCode: values.reasonCode, reason: values.reason }}
            title="Decline this loan?"
            description={
              <p>
                The case is declined and closed with your reason ({codeLabel}): “{values.reason.trim()}”. {FINAL_DECISION}
              </p>
            }
            success="Loan declined."
          />
        </div>
      )}
    </div>
  );
}
