import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'approver-token' }) }) }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(), notFound: vi.fn() }));

const { default: MyApplicationsPage } = await import('./page');
const { redirect } = await import('next/navigation');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('My applications for other roles', () => {
  it('R4: a hidden page is still refused by the API', async () => {
    // Rina's menu has no "My applications"; opening the address directly still asks the API, which says 403.
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ status: 403, detail: 'Your role does not allow this action.' }), { status: 403, headers: { 'content-type': 'application/problem+json' } }));
    vi.stubGlobal('fetch', fetchMock);
    render((await MyApplicationsPage()) ?? <></>);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.mocked(redirect)).toHaveBeenCalledWith('/'); // home routes her to her approvals queue
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByTestId('application-row')).toBeNull();
    expect(screen.queryByTestId('kpi-tile')).toBeNull();
  });
});
