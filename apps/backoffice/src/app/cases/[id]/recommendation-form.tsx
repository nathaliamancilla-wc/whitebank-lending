'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Field, MoneyInput, Input, RadioCard, Textarea } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { OVERRIDE_REASON_OPTIONS, RECOMMENDATION_KIND_LABEL, type RecommendationKind } from '@/lib/cases';
import { formatPesos, parsePesos } from '@/lib/money';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

type Field = 'kind' | 'amount' | 'tenor' | 'reason' | 'rationale';
const API_FIELD: Record<string, Field> = { kind: 'kind', amountCentavos: 'amount', tenorMonths: 'tenor', overrideReasonCode: 'reason', rationale: 'rationale' };
const REASON_REQUIRED = 'Choose a reason for this override.';
const RATIONALE_REQUIRED = 'Explain this override.';
const KINDS = ['APPROVE_AS_REQUESTED', 'COUNTER_OFFER', 'DECLINE'] as const;
const TENOR_PATTERN = /^\d{1,2}$/;

/**
 * The form's convenience checks (align-with-brief D5): a counter-offer needs
 * whole-peso amount and whole-month tenor; an override needs a reason and a
 * rationale. The API decides; its field errors replace these.
 */
const schema = z
  .object({ kind: z.enum(KINDS), amount: z.string(), tenor: z.string(), reason: z.string(), rationale: z.string() })
  .superRefine((v, ctx) => {
    if (v.kind === 'COUNTER_OFFER') {
      if (parsePesos(v.amount) === null) ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Enter the counter-offer amount in whole pesos.' });
      if (!TENOR_PATTERN.test(v.tenor.trim())) ctx.addIssue({ code: 'custom', path: ['tenor'], message: 'Enter the counter-offer tenor in whole months.' });
    }
    if (v.kind !== 'APPROVE_AS_REQUESTED') {
      if (!v.reason) ctx.addIssue({ code: 'custom', path: ['reason'], message: REASON_REQUIRED });
      if (v.rationale.trim() === '') ctx.addIssue({ code: 'custom', path: ['rationale'], message: RATIONALE_REQUIRED });
    }
  });
type Values = z.infer<typeof schema>;

/**
 * The creating officer's recommendation on a Referred case (referral-approval
 * spec, V2, U1): approve as requested, counter-offer or decline. An override
 * needs a reason and rationale; the form checks that first as a convenience,
 * the API decides, and its field errors are shown next to their fields.
 * Submitting opens a confirm dialog; only confirming sends the request. Field
 * state lives in react-hook-form; the Zod schema is checked synchronously on
 * submit so the dialog or the errors show at once.
 */
export function RecommendationForm({
  caseId,
  requested,
  approvableGrade,
}: {
  caseId: string;
  requested: { amountCentavos: number; tenorMonths: number };
  approvableGrade: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const reasonLabelId = useId();
  const {
    control,
    register,
    setValue,
    getValues,
    setError,
    clearErrors,
    formState: { errors: formErrors },
  } = useForm<Values>({
    defaultValues: { kind: approvableGrade ? 'APPROVE_AS_REQUESTED' : 'DECLINE', amount: '', tenor: '', reason: '', rationale: '' },
  });
  const kind = useWatch({ control, name: 'kind' });
  const errors: Partial<Record<Field, string>> = Object.fromEntries(
    (Object.keys(formErrors) as Field[]).flatMap((k) => (formErrors[k]?.message ? [[k, formErrors[k].message]] : [])),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<{ body: object; summary: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const override = kind !== 'APPROVE_AS_REQUESTED';

  function showErrors(found: Partial<Record<Field, string>>) {
    clearErrors();
    for (const [field, msg] of Object.entries(found) as [Field, string][]) setError(field, { type: 'manual', message: msg });
  }

  function prepare(e: React.FormEvent) {
    e.preventDefault();
    const values = getValues();
    const parsed = schema.safeParse(values);
    const found: Partial<Record<Field, string>> = {};
    if (!parsed.success) for (const issue of parsed.error.issues) found[issue.path[0] as Field] ??= issue.message;
    showErrors(found);
    setMessage(null);
    if (Object.keys(found).length > 0) return;

    let summary = `${RECOMMENDATION_KIND_LABEL[values.kind]}: ${formatPesos(requested.amountCentavos)} for ${requested.tenorMonths} months`;
    const body: Record<string, unknown> = { kind: values.kind };
    if (values.kind === 'COUNTER_OFFER') {
      const centavos = parsePesos(values.amount);
      const months = Number(values.tenor.trim());
      body.amountCentavos = centavos;
      body.tenorMonths = months;
      if (centavos !== null) summary = `Counter-offer: ${formatPesos(centavos)} for ${months} months`;
    }
    if (values.kind === 'DECLINE') summary = 'Decline';
    if (values.kind !== 'APPROVE_AS_REQUESTED') {
      body.overrideReasonCode = values.reason;
      body.rationale = values.rationale;
    }
    setPending({ body, summary });
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}/referral/recommendation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pending.body),
      });
      if (res.ok) {
        setPending(null);
        toast.success('Recommendation sent. The case is now pending approval.');
        router.refresh();
        return;
      }
      const problem = (await res.clone().json().catch(() => ({}))) as { errors?: { field: string; messages: string[] }[] };
      const mapped: Partial<Record<Field, string>> = {};
      for (const e of problem.errors ?? []) if (Object.hasOwn(API_FIELD, e.field)) mapped[API_FIELD[e.field]] = e.messages[0];
      showErrors(mapped);
      setMessage(Object.keys(mapped).length > 0 ? null : await errorMessageFrom(res));
    } catch {
      setMessage(SERVICE_UNAVAILABLE);
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  const KIND_HINT: Record<RecommendationKind, string> = {
    APPROVE_AS_REQUESTED: 'Follow the automated recommendation.',
    COUNTER_OFFER: 'A lower amount or another tenor. Needs a reason.',
    DECLINE: 'Recommend declining. Needs a reason.',
  };

  return (
    <form onSubmit={prepare} noValidate className="flex flex-col gap-4 border-t border-ink-800/8 pt-4" data-testid="recommendation-form" aria-label="Recommendation">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[15px] font-bold text-ink-800">Your recommendation</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {KINDS.map((k) => (
            <div key={k} className="flex flex-col gap-1">
              <RadioCard name="kind" value={k} label={RECOMMENDATION_KIND_LABEL[k]} checked={kind === k} disabled={!approvableGrade && k !== 'DECLINE'} onChange={() => setValue('kind', k)} />
              <p className="px-1 text-xs text-slate-500">{KIND_HINT[k]}</p>
            </div>
          ))}
        </div>
        {errors.kind && (
          <span className="text-xs font-medium text-red-700" role="alert" data-testid="error-kind">
            {errors.kind}
          </span>
        )}
      </fieldset>
      {kind === 'COUNTER_OFFER' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Counter-offer amount (₱)" error={errors.amount} errorTestId="error-amount" errorRole="alert">
            <MoneyInput {...register('amount')} placeholder="120,000" aria-invalid={errors.amount ? true : undefined} />
          </Field>
          <Field label="Tenor (months)" error={errors.tenor} errorTestId="error-tenor" errorRole="alert">
            <Input {...register('tenor')} inputMode="numeric" placeholder="36" aria-invalid={errors.tenor ? true : undefined} />
          </Field>
        </div>
      )}
      {override && (
        <>
          <Field label="Override reason" labelId={reasonLabelId} error={errors.reason} errorTestId="error-reason" errorRole="alert">
            <Controller
              control={control}
              name="reason"
              render={({ field }) => (
                <Select
                  labelledBy={reasonLabelId}
                  placeholder="Choose a reason"
                  value={field.value}
                  onChange={field.onChange}
                  options={OVERRIDE_REASON_OPTIONS.map((o) => ({ value: o.code, label: o.label }))}
                  invalid={errors.reason ? true : undefined}
                />
              )}
            />
          </Field>
          <Field label="Rationale" error={errors.rationale} errorTestId="error-rationale" errorRole="alert">
            <Textarea {...register('rationale')} maxLength={500} rows={3} aria-invalid={errors.rationale ? true : undefined} />
          </Field>
        </>
      )}
      {message && (
        <p role="alert" className="rounded-field border border-red-100 bg-red-050 px-3 py-2 text-[13px] font-medium text-red-700">
          {message}
        </p>
      )}
      <div>
        <Button type="submit" loading={busy}>
          Submit recommendation
        </Button>
      </div>
      {pending && (
        <ConfirmDialog title="Send this recommendation?" confirmLabel="Submit recommendation" busy={busy} danger={kind === 'DECLINE'} onConfirm={confirm} onCancel={() => setPending(null)}>
          <p>{pending.summary}. The case moves to Pending approval for an approver. You cannot change it after sending.</p>
        </ConfirmDialog>
      )}
    </form>
  );
}
