import { cookies } from 'next/headers';
import { apiFetch } from './api';
import { SESSION_COOKIE } from './session';

/** apiFetch with the incoming request's session cookie. Use from server components only. */
export async function serverApiFetch(path: string, init?: RequestInit): Promise<Response> {
  const sessionToken = (await cookies()).get(SESSION_COOKIE)?.value;
  return apiFetch(path, { sessionToken, init });
}
