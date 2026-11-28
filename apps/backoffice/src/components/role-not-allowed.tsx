import { ROLE_NOT_ALLOWED } from '@/lib/cases';

/** Shown when the API answers 403. The API is the control; this is only the message. */
export function RoleNotAllowed() {
  return (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-red-800">
      {ROLE_NOT_ALLOWED}
    </p>
  );
}
