import { cleanup, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const redirect = vi.fn((url: string): never => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});
let cookieValue: string | undefined;
vi.mock('next/navigation', () => ({ redirect: (url: string) => redirect(url), useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (name === 'wb_session' && cookieValue ? { value: cookieValue } : undefined) }),
}));

const { default: Home } = await import('./page');
const { default: SignInPage } = await import('./sign-in/page');

function apiAnswers(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('home page', () => {
  beforeEach(() => {
    redirect.mockClear();
    vi.unstubAllGlobals();
  });

  it('R1: home page routes by session', async () => {
    cookieValue = 'approver-token';
    const fetchMock = apiAnswers(200, { role: 'APPROVER', displayName: 'Rina Aquino', landingQueue: 'approvals' });
    await expect(Home()).rejects.toThrow('NEXT_REDIRECT /queues/approvals');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/auth\/me$/);
    expect(new Headers(init.headers).get('Cookie')).toBe('wb_session=approver-token');

    cookieValue = undefined;
    const noCall = apiAnswers(200, {});
    await expect(Home()).rejects.toThrow('NEXT_REDIRECT /sign-in');
    expect(noCall).not.toHaveBeenCalled();
  });

  it('R1: the testing account lands on Simulator controls', async () => {
    cookieValue = 'admin-token';
    apiAnswers(200, { role: 'TEST_ADMIN', displayName: 'Test Admin', landingQueue: null });
    await expect(Home()).rejects.toThrow('NEXT_REDIRECT /simulators');
  });

  it('R1: expired session in the console is sent to sign-in', async () => {
    cookieValue = 'expired-token';
    apiAnswers(401, { status: 401, detail: 'Your session is missing or has expired. Please sign in.' });
    await expect(Home()).rejects.toThrow('NEXT_REDIRECT /sign-in?expired=1');

    // The sign-in page reached with ?expired=1 shows the message.
    apiAnswers(200, { status: 'ok' }); // health
    render(await SignInPage({ searchParams: Promise.resolve({ expired: '1' }) }));
    expect(screen.getByRole('alert').textContent).toBe('Your session has expired. Please sign in again.');
    cleanup();
  });
});
