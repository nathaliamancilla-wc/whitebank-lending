import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

/**
 * Posts a case action through the console's same-origin API proxy as JSON (the
 * API refuses anything else). Returns null on success or the message to show.
 * The API is the control (non-negotiable 1); this only carries the request.
 */
export async function postCaseAction(caseId: string, action: string, body: object = {}): Promise<string | null> {
  try {
    const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.ok ? null : await errorMessageFrom(res);
  } catch {
    return SERVICE_UNAVAILABLE;
  }
}
