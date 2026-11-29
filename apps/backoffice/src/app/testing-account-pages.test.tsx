import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(), notFound: vi.fn(), useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

const { default: MyApplicationsPage } = await import('./cases/page');
const { default: SimulatorsPage } = await import('./simulators/page');
const { redirect } = await import('next/navigation');

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });

const ADMIN = { id: 'u-admin', username: 'test.admin', displayName: 'Test Admin', role: 'TEST_ADMIN', authorityCentavos: null, allowedGrades: null, landingQueue: null };
const ITEMS = [
  { id: 'c3', reference: 'PL-000003', status: 'SUBMITTED', applicantName: 'Bea Flores', amountCentavos: 5_000_000, tenorMonths: 12, createdAt: '2026-11-28T09:00:00.000Z' },
  { id: 'c2', reference: 'PL-000002', status: 'REFERRED', applicantName: 'Joel Reyes', amountCentavos: 20_000_000, tenorMonths: 36, createdAt: '2026-11-28T08:00:00.000Z' },
  { id: 'c1', reference: 'PL-000001', status: 'DISBURSED', applicantName: 'Maria Santos', amountCentavos: 15_000_000, tenorMonths: 24, createdAt: '2026-11-28T07:00:00.000Z' },
];

beforeEach(() => vi.mocked(redirect).mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('testing account pages (add-simulator-admin)', () => {
  it('R4: the All cases page lists every case', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).endsWith('/auth/me') ? json(200, ADMIN) : json(200, { items: ITEMS, count: 3 }))));
    render(await MyApplicationsPage());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('All cases');
    const rows = screen.getAllByTestId('application-row');
    expect(rows.map((r) => r.querySelector('a')?.textContent)).toEqual(['PL-000003', 'PL-000002', 'PL-000001']);
    expect(rows[2].textContent).toContain('Maria Santos');
    expect(rows[2].textContent).toContain('₱150,000.00');
    expect(rows[2].textContent).toContain('24 months');
    expect(screen.getByRole('link', { name: 'PL-000001' }).getAttribute('href')).toBe('/cases/c1');
    // Read-only: no way to start an application.
    expect(screen.queryByRole('link', { name: /New application/ })).toBeNull();
  });

  it('U3: console simulator controls are labelled simulated (as Test Admin, under Testing)', async () => {
    const items = ['bureau', 'kyc-aml', 'core', 'e-signature', 'disbursement'].map((name) => ({ name, label: name, fault: 'none', simulated: true }));
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { items })));
    render((await SimulatorsPage()) ?? <></>);
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(crumbs.textContent).toBe('Testing/Simulator controls');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Simulator controls');
    expect(screen.getAllByRole('combobox')).toHaveLength(5);
    expect(document.body.textContent).toMatch(/[Ss]imulated/);
    expect(vi.mocked(redirect)).not.toHaveBeenCalled();
  });

  it('R4: a staff user opening Simulator controls is sent to their queue', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(403, { status: 403, detail: 'Your role does not allow this action.' })));
    render((await SimulatorsPage()) ?? <></>);
    expect(vi.mocked(redirect)).toHaveBeenCalledWith('/'); // home routes them to their own queue
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
  });
});
