import type { CaseStatus } from '@/lib/cases';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

/** What a case action came back with: the case's status, or the message to show. */
export type CaseActionResult = { ok: true; status: CaseStatus | null } | { ok: false; message: string };

/**
 * Posts a case action through the console's same-origin API proxy as JSON (the
 * API refuses anything else). On success it returns the status of the case
 * the API sent back (or null if the body has none), so the console can tell
 * an accepted action that ended in a failure status from a real success
 * (design D15). The API is the control (non-negotiable 1); this only carries
 * the request.
 */
export async function postCaseAction(caseId: string, action: string, body: object = {}): Promise<CaseActionResult> {
  try {
    const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, message: await errorMessageFrom(res) };
    return { ok: true, status: await statusFrom(res) };
  } catch {
    return { ok: false, message: SERVICE_UNAVAILABLE };
  }
}

async function statusFrom(res: Response): Promise<CaseStatus | null> {
  try {
    const data: unknown = await res.json();
    const status = data && typeof data === 'object' ? (data as { status?: unknown }).status : undefined;
    return typeof status === 'string' ? (status as CaseStatus) : null;
  } catch {
    return null;
  }
}
