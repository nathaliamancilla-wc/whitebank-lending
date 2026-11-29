import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'officer-token' }) }) }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(), notFound: vi.fn() }));

const { default: MyApplicationsPage } = await import('./page');
const { redirect } = await import('next/navigation');

function apiAnswers(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const ITEMS = [
  { id: 'c2', reference: 'PL-000002', status: 'SUBMITTED', applicantName: 'Joel Reyes', amountCentavos: 20_000_000, tenorMonths: 36, createdAt: '2026-11-28T08:00:00.000Z' },
  { id: 'c1', reference: 'PL-000001', status: 'SUBMITTED', applicantName: 'Maria Santos', amountCentavos: 15_000_000, tenorMonths: 24, createdAt: '2026-11-28T07:00:00.000Z' },
];

describe('My applications page', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("A3: My applications lists the officer's cases", async () => {
    const fetchMock = apiAnswers(200, { items: ITEMS, count: 2 });
    render(await MyApplicationsPage());
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toMatch(/\/cases$/);

    const rows = screen.getAllByTestId('application-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('PL-000002');
    expect(rows[1].textContent).toContain('PL-000001');
    expect(rows[1].textContent).toContain('Maria Santos');
    expect(rows[1].textContent).toContain('₱150,000.00');
    expect(rows[1].textContent).toContain('24 months');
    expect(rows[1].textContent).toContain('Submitted');
    expect(screen.getByRole('link', { name: 'PL-000001' }).getAttribute('href')).toBe('/cases/c1');
    cleanup();

    apiAnswers(200, { items: [], count: 0 });
    render(await MyApplicationsPage());
    expect(screen.getByText('No applications yet')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('a 403 from the API sends the user home to their own queue', async () => {
    // Changed in refresh-backoffice-ui at Nathalia's request: a refused role is redirected, not shown a message.
    apiAnswers(403, { status: 403, detail: 'Your role does not allow this action.' });
    render((await MyApplicationsPage()) ?? <></>);
    expect(vi.mocked(redirect)).toHaveBeenCalledWith('/');
    expect(screen.queryByRole('table')).toBeNull();
  });
});
