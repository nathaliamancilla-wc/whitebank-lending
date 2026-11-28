import { beforeEach, describe, expect, it, vi } from 'vitest';

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});
vi.mock('next/navigation', () => ({ redirect: (url: string) => redirect(url) }));

const { apiBaseUrl, apiFetch, apiUrl, fetchApiHealth } = await import('./api');

describe('apiBaseUrl', () => {
  it('prefers the server-side API_URL and strips trailing slashes', () => {
    expect(apiBaseUrl({ API_URL: 'http://api:4000//', NEXT_PUBLIC_API_URL: 'http://x' })).toBe('http://api:4000');
  });

  it('falls back to localhost', () => {
    expect(apiBaseUrl({})).toBe('http://localhost:4000');
  });
});

describe('apiUrl', () => {
  it('joins the base URL and path with exactly one slash', () => {
    expect(apiUrl('/auth/me', 'http://api:4000')).toBe('http://api:4000/auth/me');
    expect(apiUrl('queues/referrals', 'http://api:4000')).toBe('http://api:4000/queues/referrals');
  });
});

describe('fetchApiHealth', () => {
  it('reports a healthy API', async () => {
    const fake = (async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 })) as typeof fetch;
    expect(await fetchApiHealth(fake, 'http://api')).toEqual({ reachable: true, status: 'ok' });
  });

  it('reports a non-2xx answer without throwing', async () => {
    const fake = (async () => new Response('nope', { status: 503 })) as typeof fetch;
    expect(await fetchApiHealth(fake, 'http://api')).toEqual({ reachable: false, reason: 'API answered 503' });
  });

  it('reports a network failure without throwing', async () => {
    const fake = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    expect(await fetchApiHealth(fake, 'http://api')).toEqual({ reachable: false, reason: 'API is not reachable' });
  });
});

describe('apiFetch', () => {
  beforeEach(() => {
    redirect.mockClear();
  });

  const respond = (status: number) => vi.fn(async () => new Response('{}', { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

  it('calls the API URL and forwards the session cookie', async () => {
    const fetchImpl = respond(200);
    const res = await apiFetch('/auth/me', { sessionToken: 'tok.en.sig', fetchImpl, baseUrl: 'http://api:4000' });
    expect(res.status).toBe(200);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://api:4000/auth/me');
    expect(new Headers(init.headers).get('Cookie')).toBe('wb_session=tok.en.sig');
    expect(init.cache).toBe('no-store');
  });

  it('sends no cookie when there is no session', async () => {
    const fetchImpl = respond(200);
    await apiFetch('/health', { fetchImpl, baseUrl: 'http://api' });
    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).has('Cookie')).toBe(false);
  });

  it('R1: expired session in the console is sent to sign-in (401 → expired redirect)', async () => {
    await expect(apiFetch('/queues/approvals', { sessionToken: 'old', fetchImpl: respond(401), baseUrl: 'http://api' })).rejects.toThrow(
      'NEXT_REDIRECT /sign-in?expired=1',
    );
    expect(redirect).toHaveBeenCalledWith('/sign-in?expired=1');
  });

  it('passes a sign-in 401 through unchanged (wrong password, not an expired session)', async () => {
    const res = await apiFetch('/auth/sign-in', { fetchImpl: respond(401), baseUrl: 'http://api' });
    expect(res.status).toBe(401);
    expect(redirect).not.toHaveBeenCalled();
  });

  it('does not redirect on 403', async () => {
    const res = await apiFetch('/queues/approvals', { sessionToken: 't', fetchImpl: respond(403), baseUrl: 'http://api' });
    expect(res.status).toBe(403);
    expect(redirect).not.toHaveBeenCalled();
  });
});
