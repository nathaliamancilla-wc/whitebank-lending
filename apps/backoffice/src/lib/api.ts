import { redirect } from 'next/navigation';
import { SESSION_COOKIE } from './session';

/** Base URL of the lending API, without a trailing slash. Server-side only. */
export function apiBaseUrl(env: Record<string, string | undefined> = process.env): string {
  const raw = env.API_URL ?? env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
  return raw.replace(/\/+$/, '');
}

/** The URL for an API path, e.g. `/auth/me` → `http://localhost:4000/auth/me`. */
export function apiUrl(path: string, baseUrl = apiBaseUrl()): string {
  return `${baseUrl}/${path.replace(/^\/+/, '')}`;
}

export type ApiHealth = { reachable: true; status: string } | { reachable: false; reason: string };

/** Checks the API health endpoint. Never throws: an unreachable API is a state to show, not a crash. */
export async function fetchApiHealth(fetchImpl: typeof fetch = fetch, baseUrl = apiBaseUrl()): Promise<ApiHealth> {
  try {
    const res = await fetchImpl(`${baseUrl}/health`, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
    if (!res.ok) return { reachable: false, reason: `API answered ${res.status}` };
    const body = (await res.json()) as { status?: string };
    return { reachable: true, status: body.status ?? 'unknown' };
  } catch {
    return { reachable: false, reason: 'API is not reachable' };
  }
}

export const EXPIRED_SIGN_IN_PATH = '/sign-in?expired=1';
const SIGN_IN_API_PATH = '/auth/sign-in';

export interface ApiFetchOptions {
  /** The session cookie value from the incoming request, forwarded as-is. */
  sessionToken?: string;
  init?: RequestInit;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}

/**
 * Server-side call to the API (server components). Forwards the user's session
 * cookie, and turns any 401 into a redirect to the sign-in page with the
 * "session expired" message, except for the sign-in call itself, whose 401
 * means a wrong password and is returned to the caller unchanged.
 */
export async function apiFetch(path: string, options: ApiFetchOptions = {}): Promise<Response> {
  const { sessionToken, init = {}, fetchImpl = fetch, baseUrl } = options;
  const headers = new Headers(init.headers);
  if (sessionToken) headers.set('Cookie', `${SESSION_COOKIE}=${sessionToken}`);

  const res = await fetchImpl(apiUrl(path, baseUrl), { cache: 'no-store', ...init, headers });
  if (res.status === 401 && path !== SIGN_IN_API_PATH) redirect(EXPIRED_SIGN_IN_PATH);
  return res;
}
