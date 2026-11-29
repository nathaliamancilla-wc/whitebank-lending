export const SERVICE_UNAVAILABLE = 'The service is unavailable. Try again later.';

/**
 * The message to show for a failed API response: the problem-details `detail`
 * when the API answered (4xx, or a 503 naming an unavailable provider), or "service unavailable" when it did not (the console's
 * proxy answers a plain-text 500 when the API is down).
 */
export async function errorMessageFrom(res: Response): Promise<string> {
  const type = res.headers.get('content-type') ?? '';
  // A 503 problem from the API names the unavailable service (e.g. e-signature); other 5xx stay generic.
  if ((res.status < 500 || res.status === 503) && type.includes('json')) {
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === 'string' && body.detail) return body.detail;
    } catch {
      // fall through
    }
  }
  return SERVICE_UNAVAILABLE;
}

const SAFE_REQUEST_ID = /^[A-Za-z0-9-]{1,64}$/;

/**
 * The request ID of a failed API answer, to show staff so support can find it
 * (non-negotiable 15): the `x-request-id` header, or the problem's
 * `requestId`. Only a plain ID is returned; nothing else from the body is read
 * or shown, and nothing is logged.
 */
export async function requestIdFrom(res: Response): Promise<string | null> {
  const header = res.headers.get('x-request-id');
  if (header && SAFE_REQUEST_ID.test(header)) return header;
  try {
    const body = (await res.clone().json()) as { requestId?: unknown };
    if (typeof body.requestId === 'string' && SAFE_REQUEST_ID.test(body.requestId)) return body.requestId;
  } catch {
    // not JSON: no ID to show
  }
  return null;
}
