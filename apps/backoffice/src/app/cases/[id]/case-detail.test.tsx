import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const notFound = vi.fn((): never => {
  throw new Error('NEXT_NOT_FOUND');
});
vi.mock('next/navigation', () => ({ notFound: () => notFound(), redirect: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'officer-token' }) }) }));

const { default: CasePage } = await import('./page');
const { default: CaseNotFound } = await import('./not-found');

const CASE = {
  id: '3b7c1f0e-2a4d-4e6f-8a1b-2c3d4e5f6a7b',
  reference: 'PL-000001',
  status: 'SUBMITTED',
  productCode: 'PL',
  productConfigVersion: 'v1',
  applicant: { id: '6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f01', fullName: 'Maria Santos', birthDate: '1992-05-14' },
  amountCentavos: 15_000_000,
  tenorMonths: 24,
  declaredMonthlyIncomeCentavos: 8_500_000,
  createdBy: { id: 'u1', displayName: 'Paolo Tan' },
  createdAt: '2026-11-28T07:00:00.000Z',
  updatedAt: '2026-11-28T07:00:00.000Z',
  history: [
    {
      action: 'APPLICATION_SUBMITTED',
      fromStatus: null,
      toStatus: 'SUBMITTED',
      actor: { id: 'u1', displayName: 'Paolo Tan', role: 'LOAN_OFFICER' },
      occurredAt: '2026-11-28T07:00:00.000Z',
      requestId: 'req-00000001',
    },
  ],
};

function apiAnswers(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const params = Promise.resolve({ id: CASE.id });

beforeEach(() => {
  notFound.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('case detail page', () => {
  it('A3: console case page shows the same after a reload', async () => {
    const fetchMock = apiAnswers(200, CASE);
    const snapshots: string[] = [];
    for (let load = 0; load < 2; load++) {
      const view = render(await CasePage({ params }));
      expect(screen.getByTestId('case-reference').textContent).toBe('PL-000001');
      expect(screen.getByTestId('case-status').textContent).toBe('Submitted');
      const text = document.body.textContent ?? '';
      for (const expected of ['Maria Santos', '₱150,000.00', '24 months', '₱85,000.00', 'Paolo Tan']) expect(text).toContain(expected);
      const history = screen.getAllByTestId('history-row');
      expect(history).toHaveLength(1);
      expect(history[0].textContent).toContain('APPLICATION_SUBMITTED');
      expect(history[0].textContent).toContain('Loan officer');
      snapshots.push(text);
      view.unmount();
    }
    expect(snapshots[1]).toBe(snapshots[0]);
    // Each load asks the API, never a cache.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetchMock.mock.calls as unknown as [string, RequestInit][]) {
      expect(url).toMatch(new RegExp(`/cases/${CASE.id}$`));
      expect(init.cache).toBe('no-store');
    }
  });

  it('U3: case detail labels synthetic data', async () => {
    apiAnswers(200, CASE);
    render(await CasePage({ params }));
    expect(screen.getByTestId('synthetic-label').textContent).toBe('Synthetic data: demo applicants only');
  });

  it("R4: console shows not found for a case outside the user's role", async () => {
    apiAnswers(404, { status: 404, title: 'Not found', detail: 'Case not found.' });
    await expect(CasePage({ params })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFound).toHaveBeenCalledTimes(1);

    render(<CaseNotFound />);
    expect(screen.getByRole('heading').textContent).toBe('Case not found');
    expect(document.body.textContent).not.toContain('Maria Santos');
  });
});
