'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { type Applicant, type CaseView, fieldForApiError, LIMITS, SYNTHETIC_LABEL } from '@/lib/cases';
import { parsePesos } from '@/lib/money';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

const pesosBetween = (min: number, max: number, message: string) =>
  z.string().refine((text) => {
    const centavos = parsePesos(text);
    return centavos !== null && centavos >= min && centavos <= max;
  }, message);

/** Quick feedback only: the same limits and wording as the API, which is the control. */
const schema = z.object({
  applicant: z.string().min(1, LIMITS.applicant.message),
  amount: pesosBetween(LIMITS.amount.min, LIMITS.amount.max, LIMITS.amount.message),
  tenor: z.string().refine((text) => {
    if (!/^\d+$/.test(text.trim())) return false;
    const months = Number(text.trim());
    return months >= LIMITS.tenor.min && months <= LIMITS.tenor.max;
  }, LIMITS.tenor.message),
  income: pesosBetween(LIMITS.income.min, LIMITS.income.max, LIMITS.income.message),
});
type FormValues = z.infer<typeof schema>;

interface ApiFieldError {
  field: string;
  messages: string[];
}

function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

/**
 * New personal loan application (design D9). Amounts are typed in pesos and
 * sent as integer centavos. One Idempotency-Key per form, reused on every
 * retry, so a double click or a retry after a network error never creates a
 * second case (A-20).
 */
export function ApplicationForm({ applicants }: { applicants: Applicant[] }) {
  const router = useRouter();
  // One key per form, made once (lazy initial state) and reused on every retry.
  const [idempotencyKey] = useState(newIdempotencyKey);
  const inFlight = useRef(false);
  const [alert, setAlert] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { applicant: '', amount: '', tenor: '', income: '' },
  });

  async function onSubmit(values: FormValues) {
    if (inFlight.current) return;
    inFlight.current = true;
    setAlert(null);
    try {
      const res = await fetch('/api/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          applicantId: values.applicant,
          amountCentavos: parsePesos(values.amount),
          tenorMonths: Number(values.tenor.trim()),
          declaredMonthlyIncomeCentavos: parsePesos(values.income),
        }),
      });
      if (res.ok) {
        const created = (await res.json()) as CaseView;
        router.push(`/cases/${created.id}`);
        return;
      }
      if (res.status === 400) {
        const body = (await res.clone().json().catch(() => ({}))) as { errors?: ApiFieldError[] };
        const unmapped: string[] = [];
        for (const e of body.errors ?? []) {
          const field = fieldForApiError(e.field);
          if (field) setError(field, { type: 'server', message: e.messages.join(' ') });
          else unmapped.push(...e.messages);
        }
        if (body.errors?.length && unmapped.length === 0) return;
        if (unmapped.length) {
          setAlert(unmapped.join(' '));
          return;
        }
      }
      setAlert(await errorMessageFrom(res));
    } catch {
      // Nothing is known to be saved; a retry reuses the same key, so it cannot duplicate.
      setAlert(SERVICE_UNAVAILABLE);
    } finally {
      inFlight.current = false;
    }
  }

  const fieldClass = 'rounded-lg border border-slate-300 px-3 py-2 font-normal';
  const errorText = (message?: string) => message && <span className="text-xs font-normal text-red-700">{message}</span>;

  return (
    <form onSubmit={(event) => handleSubmit(onSubmit)(event)} noValidate className="flex max-w-lg flex-col gap-4">
      {alert && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {alert}
        </p>
      )}
      <fieldset disabled={isSubmitting} className="flex flex-col gap-4 disabled:opacity-60">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Applicant
          <select {...register('applicant')} className={fieldClass} aria-invalid={errors.applicant ? true : undefined}>
            <option value="">Choose an applicant</option>
            {applicants.map((a) => (
              <option key={a.id} value={a.id}>
                {a.fullName} (born {a.birthDate})
              </option>
            ))}
          </select>
          <span className="text-xs font-normal text-amber-800" data-testid="synthetic-label">
            {SYNTHETIC_LABEL}
          </span>
          {errorText(errors.applicant?.message)}
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Amount (₱)
          <input {...register('amount')} inputMode="numeric" placeholder="150,000" className={fieldClass} aria-invalid={errors.amount ? true : undefined} />
          {errorText(errors.amount?.message)}
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Tenor (months)
          <input {...register('tenor')} inputMode="numeric" placeholder="24" className={fieldClass} aria-invalid={errors.tenor ? true : undefined} />
          {errorText(errors.tenor?.message)}
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Declared monthly income (₱)
          <input {...register('income')} inputMode="numeric" placeholder="85,000" className={fieldClass} aria-invalid={errors.income ? true : undefined} />
          {errorText(errors.income?.message)}
        </label>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed"
        >
          {isSubmitting ? 'Submitting…' : 'Submit application'}
        </button>
      </fieldset>
    </form>
  );
}
