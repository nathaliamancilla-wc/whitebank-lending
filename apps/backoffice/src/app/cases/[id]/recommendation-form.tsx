'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { OVERRIDE_REASON_OPTIONS, RECOMMENDATION_KIND_LABEL, type RecommendationKind } from '@/lib/cases';
import { formatPesos, parsePesos } from '@/lib/money';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

type Field = 'kind' | 'amount' | 'tenor' | 'reason' | 'rationale';
const API_FIELD: Record<string, Field> = { kind: 'kind', amountCentavos: 'amount', tenorMonths: 'tenor', overrideReasonCode: 'reason', rationale: 'rationale' };
const REASON_REQUIRED = 'Choose a reason for this override.';
const RATIONALE_REQUIRED = 'Explain this override.';

/**
 * The creating officer's recommendation on a Referred case (referral-approval
 * spec, V2, U1): approve as requested, counter-offer or decline. An override
 * needs a reason and rationale; the form checks that first as a convenience,
 * the API decides, and its field errors are shown next to their fields.
 * Submitting opens a confirm dialog; only confirming sends the request.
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
  const [kind, setKind] = useState<RecommendationKind>(approvableGrade ? 'APPROVE_AS_REQUESTED' : 'DECLINE');
  const [amount, setAmount] = useState('');
  const [tenor, setTenor] = useState('');
  const [reason, setReason] = useState('');
  const [rationale, setRationale] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<{ body: object; summary: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const override = kind !== 'APPROVE_AS_REQUESTED';

  function prepare(e: React.FormEvent) {
    e.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    let summary = `${RECOMMENDATION_KIND_LABEL[kind]}: ${formatPesos(requested.amountCentavos)} for ${requested.tenorMonths} months`;
    const body: Record<string, unknown> = { kind };
    if (kind === 'COUNTER_OFFER') {
      const centavos = parsePesos(amount);
      const months = /^\d{1,2}$/.test(tenor.trim()) ? Number(tenor.trim()) : null;
      if (centavos === null) found.amount = 'Enter the counter-offer amount in whole pesos.';
      if (months === null) found.tenor = 'Enter the counter-offer tenor in whole months.';
      body.amountCentavos = centavos;
      body.tenorMonths = months;
      if (centavos !== null && months !== null) summary = `Counter-offer: ${formatPesos(centavos)} for ${months} months`;
    }
    if (kind === 'DECLINE') summary = 'Decline';
    if (override) {
      if (!reason) found.reason = REASON_REQUIRED;
      if (rationale.trim() === '') found.rationale = RATIONALE_REQUIRED;
      body.overrideReasonCode = reason;
      body.rationale = rationale;
    }
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length === 0) setPending({ body, summary });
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
        router.refresh();
        return;
      }
      const problem = (await res.clone().json().catch(() => ({}))) as { errors?: { field: string; messages: string[] }[] };
      const mapped: Partial<Record<Field, string>> = {};
      for (const e of problem.errors ?? []) if (Object.hasOwn(API_FIELD, e.field)) mapped[API_FIELD[e.field]] = e.messages[0];
      setErrors(mapped);
      setMessage(Object.keys(mapped).length > 0 ? null : await errorMessageFrom(res));
    } catch {
      setMessage(SERVICE_UNAVAILABLE);
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  const error = (f: Field) =>
    errors[f] ? (
      <span className="text-red-700" role="alert" data-testid={`error-${f}`}>
        {errors[f]}
      </span>
    ) : null;
  const fieldClass = 'rounded-lg border border-slate-300 p-2';

  return (
    <form onSubmit={prepare} noValidate className="flex flex-col gap-3 border-t border-slate-100 pt-3" data-testid="recommendation-form" aria-label="Recommendation">
      <fieldset className="flex flex-col gap-1">
        <legend className="font-medium">Your recommendation</legend>
        {(['APPROVE_AS_REQUESTED', 'COUNTER_OFFER', 'DECLINE'] as const).map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input type="radio" name="kind" value={k} checked={kind === k} disabled={!approvableGrade && k !== 'DECLINE'} onChange={() => setKind(k)} />
            {RECOMMENDATION_KIND_LABEL[k]}
          </label>
        ))}
        {error('kind')}
      </fieldset>
      {kind === 'COUNTER_OFFER' && (
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-col gap-1">
            <span className="font-medium">Counter-offer amount (₱)</span>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" placeholder="120,000" className={fieldClass} />
            {error('amount')}
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium">Tenor (months)</span>
            <input value={tenor} onChange={(e) => setTenor(e.target.value)} inputMode="numeric" placeholder="36" className={fieldClass} />
            {error('tenor')}
          </label>
        </div>
      )}
      {override && (
        <>
          <label className="flex flex-col gap-1">
            <span className="font-medium">Override reason</span>
            <select value={reason} onChange={(e) => setReason(e.target.value)} className={fieldClass}>
              <option value="">Choose a reason</option>
              {OVERRIDE_REASON_OPTIONS.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
            {error('reason')}
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium">Rationale</span>
            <textarea value={rationale} maxLength={500} onChange={(e) => setRationale(e.target.value)} className={fieldClass} rows={3} />
            {error('rationale')}
          </label>
        </>
      )}
      {message && (
        <p role="alert" className="text-red-700">
          {message}
        </p>
      )}
      <button type="submit" disabled={busy} className="self-start rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60">
        Submit recommendation
      </button>
      {pending && (
        <ConfirmDialog title="Send this recommendation?" confirmLabel="Submit recommendation" busy={busy} onConfirm={confirm} onCancel={() => setPending(null)}>
          <p>{pending.summary}. The case moves to Pending approval for an approver.</p>
        </ConfirmDialog>
      )}
    </form>
  );
}
