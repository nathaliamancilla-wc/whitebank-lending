'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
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
export function SignInForm({ disabled, expired }: { disabled: boolean; expired: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(disabled ? SERVICE_UNAVAILABLE : null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } });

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
        <p role="alert" className={`rounded-lg px-3 py-2 text-sm ${error ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'}`}>
          {notice}
        </p>
      )}
      <fieldset disabled={disabled || isSubmitting} className="flex flex-col gap-4 disabled:opacity-60">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Username
          <input
            {...register('username')}
            autoComplete="username"
            autoCapitalize="none"
            className="rounded-lg border border-slate-300 px-3 py-2 font-normal"
            aria-invalid={errors.username ? true : undefined}
          />
          {errors.username && <span className="text-xs font-normal text-red-700">{errors.username.message}</span>}
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Password
          <input
            {...register('password')}
            type="password"
            autoComplete="current-password"
            className="rounded-lg border border-slate-300 px-3 py-2 font-normal"
            aria-invalid={errors.password ? true : undefined}
          />
          {errors.password && <span className="text-xs font-normal text-red-700">{errors.password.message}</span>}
        </label>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed"
        >
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </fieldset>
    </form>
  );
}
