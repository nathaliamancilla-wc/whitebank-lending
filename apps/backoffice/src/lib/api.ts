/** Base URL of the lending API, without a trailing slash. */
export function apiBaseUrl(env: Record<string, string | undefined> = process.env): string {
  const raw = env.API_URL ?? env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
  return raw.replace(/\/+$/, '');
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
