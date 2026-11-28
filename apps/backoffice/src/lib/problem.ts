export const SERVICE_UNAVAILABLE = 'The service is unavailable. Try again later.';

/**
 * The message to show for a failed API response: the problem-details `detail`
 * when the API answered, or "service unavailable" when it did not (the console's
 * proxy answers a plain-text 500 when the API is down).
 */
export async function errorMessageFrom(res: Response): Promise<string> {
  const type = res.headers.get('content-type') ?? '';
  if (res.status < 500 && type.includes('json')) {
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === 'string' && body.detail) return body.detail;
    } catch {
      // fall through
    }
  }
  return SERVICE_UNAVAILABLE;
}
