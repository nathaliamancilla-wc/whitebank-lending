import { Callout } from './ui/callout';
import { ROLE_NOT_ALLOWED } from '@/lib/cases';

/** Shown when the API answers 403. The API is the control; this is only the message. */
export function RoleNotAllowed() {
  return (
    <div role="alert">
      <Callout tone="bad" title={ROLE_NOT_ALLOWED} />
    </div>
  );
}
