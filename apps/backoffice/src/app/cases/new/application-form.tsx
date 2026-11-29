'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input, MoneyInput } from '@/components/ui/field';
import { Pill } from '@/components/ui/pill';
import { Select } from '@/components/ui/select';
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
  const applicantLabelId = useId();
  const {
    register,
    control,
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

  const applicantOptions = applicants.map((a) => ({ value: a.id, label: `${a.fullName} (born ${a.birthDate})` }));

  return (
    <form onSubmit={(event) => handleSubmit(onSubmit)(event)} noValidate className="flex flex-col gap-5">
      {alert && (
        <p role="alert" className="rounded-field border border-red-100 bg-red-050 px-3 py-2 text-[13px] font-medium text-red-700">
          {alert}
        </p>
      )}
      <fieldset disabled={isSubmitting} className="flex flex-col gap-5 disabled:opacity-60">
        <Field
          label="Applicant"
          labelId={applicantLabelId}
          hint={
            <span className="w-fit" data-testid="synthetic-label">
              <Pill tone="warn">{SYNTHETIC_LABEL}</Pill>
            </span>
          }
          error={errors.applicant?.message}
        >
          <Controller
            control={control}
            name="applicant"
            render={({ field }) => (
              <Select
                ref={field.ref}
                labelledBy={applicantLabelId}
                placeholder="Choose an applicant"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={applicantOptions}
                invalid={errors.applicant ? true : undefined}
                disabled={isSubmitting}
              />
            )}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Amount (₱)" error={errors.amount?.message}>
            <MoneyInput {...register('amount')} placeholder="150,000" aria-invalid={errors.amount ? true : undefined} />
          </Field>
          <Field label="Tenor (months)" error={errors.tenor?.message}>
            <Input {...register('tenor')} inputMode="numeric" placeholder="24" aria-invalid={errors.tenor ? true : undefined} />
          </Field>
        </div>
        <Field label="Declared monthly income (₱)" error={errors.income?.message}>
          <MoneyInput {...register('income')} placeholder="85,000" aria-invalid={errors.income ? true : undefined} />
        </Field>
        <div className="flex items-center gap-3 border-t border-ink-800/8 pt-5">
          <Button type="submit" size="lg" loading={isSubmitting}>
            {isSubmitting ? 'Submitting…' : 'Submit application'}
          </Button>
          <p className="text-xs text-slate-500">The automated decision runs as soon as you submit.</p>
        </div>
      </fieldset>
    </form>
  );
}
