'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';
import { landingPathFor, type StaffUser } from '@/lib/session';

const schema = z.object({
  username: z.string().trim().min(1, 'Enter your username.').max(64, 'Usernames are at most 64 characters.'),
  password: z.string().min(1, 'Enter your password.'),
});
type SignInValues = z.infer<typeof schema>;

export const EXPIRED_MESSAGE = 'Your session has expired. Please sign in again.';

/** Username and password form. Posts JSON to the console's /api proxy; the API decides. */
export function SignInForm({
  disabled,
  expired,
  prefill,
}: {
  disabled: boolean;
  expired: boolean;
  /** A demo account to put in the form: its username and, when configured, the demo password (A-81). A new `nonce` puts it again. */
  prefill?: { username: string; password?: string; nonce: number };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(disabled ? SERVICE_UNAVAILABLE : null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } });

  useEffect(() => {
    if (!prefill) return;
    setValue('username', prefill.username, { shouldValidate: false });
    if (prefill.password) setValue('password', prefill.password, { shouldValidate: false });
  }, [prefill, setValue]);

  async function onSubmit(values: SignInValues) {
    setError(null);
    try {
      const res = await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        setError(await errorMessageFrom(res));
        return;
      }
      const user = (await res.json()) as StaffUser;
      router.replace(landingPathFor(user.role));
    } catch {
      setError(SERVICE_UNAVAILABLE);
    }
  }

  // The expired notice is shown only until something else needs saying.
  const notice = error ?? (expired ? EXPIRED_MESSAGE : null);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {notice && (
        <p
          role="alert"
          className={`rounded-field border px-3 py-2 text-[13px] font-medium ${error ? 'border-red-100 bg-red-050 text-red-700' : 'border-gold-200 bg-gold-050 text-gold-700'}`}
        >
          {notice}
        </p>
      )}
      <fieldset disabled={disabled || isSubmitting} className="flex flex-col gap-4 disabled:opacity-60">
        <Field label="Username" error={errors.username?.message}>
          <Input {...register('username')} autoComplete="username" autoCapitalize="none" aria-invalid={errors.username ? true : undefined} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <Input {...register('password')} type="password" autoComplete="current-password" aria-invalid={errors.password ? true : undefined} />
        </Field>
        <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </fieldset>
    </form>
  );
}
