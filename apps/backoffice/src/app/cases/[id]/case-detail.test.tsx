import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const notFound = vi.fn((): never => {
  throw new Error('NEXT_NOT_FOUND');
});
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ notFound: () => notFound(), redirect: vi.fn(), useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'officer-token' }) }) }));

const { default: CasePage } = await import('./page');
const { default: CaseNotFound } = await import('./not-found');

const CASE = {
  id: '3b7c1f0e-2a4d-4e6f-8a1b-2c3d4e5f6a7b',
  reference: 'PL-000001',
  status: 'APPROVED',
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
    {
      action: 'DECISION_AUTO_APPROVED',
      fromStatus: 'SUBMITTED',
      toStatus: 'APPROVED',
      actor: { id: 'u1', displayName: 'Paolo Tan', role: 'LOAN_OFFICER' },
      occurredAt: '2026-11-28T07:00:01.000Z',
      requestId: 'req-00000001',
    },
  ],
  decision: {
    outcome: 'AUTO_APPROVED',
    score: 746,
    grade: 'A',
    dtiPercent: '16.1',
    reasons: [],
    ruleResults: [
      { rule: 'AGE', label: 'Age on the application date is 21 to 65', result: 'pass' },
      { rule: 'SANCTIONS', label: 'No sanctions or watchlist match', result: 'pass' },
      { rule: 'EXISTING_DEFAULT', label: 'No current default at the bureau', result: 'pass' },
      { rule: 'DTI_CAP', label: 'Debt-to-income is at most 60%', result: 'pass' },
    ],
    providers: { bureau: 'answered', kycAml: 'answered', core: 'answered' },
    providerData: { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 500_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 6, stableSalaryInflow: true } },
    rulesetVersion: 'ruleset-v1',
    scorecardVersion: 'scorecard-v1',
    decidedAt: '2026-11-28T07:00:01.000Z',
    replay: { identical: true },
    simulated: true,
  },
  offer: {
    amountCentavos: 15_000_000,
    tenorMonths: 24,
    grade: 'A',
    monthlyRateBp: 120,
    interestCentavos: 4_320_000,
    totalRepayableCentavos: 19_320_000,
    acceptance: null,
  },
  bookingChecklist: [
    { key: 'decisionComplete', label: 'Decision or approval complete', passed: true },
    { key: 'offerAccepted', label: 'Offer accepted', passed: false },
    { key: 'documentsSigned', label: 'Documents signed', passed: false },
  ],
  booking: null,
  loanAccount: null,
  disbursement: null,
  bookingAttempts: [],
};

const PAOLO = { id: 'u1', username: 'paolo.tan', displayName: 'Paolo Tan', role: 'LOAN_OFFICER', authorityCentavos: null, allowedGrades: null, landingQueue: 'referrals' };

const REFERRED = {
  ...CASE,
  status: 'REFERRED',
  offer: null,
  bookingChecklist: null,
  decision: {
    ...CASE.decision,
    outcome: 'REFERRED',
    score: 612,
    grade: 'C',
    reasons: [
      { code: 'SCORE_GREY_ZONE', label: 'Credit score is in the 600 to 699 review band' },
      { code: 'THIN_FILE', label: 'Thin bureau file: too little credit history to score confidently' },
    ],
  },
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** The API by URL: the case for `/cases/<id>`, the signed-in user (Paolo) for `/auth/me`. */
function apiAnswers(status: number, body: unknown) {
  const fetchMock = vi.fn(async (url: string) => (String(url).endsWith('/auth/me') ? json(200, PAOLO) : json(status, body)));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const params = Promise.resolve({ id: CASE.id });

beforeEach(() => {
  notFound.mockClear();
  refresh.mockClear();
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
      expect(screen.getByTestId('case-status').textContent).toBe('Approved');
      expect(screen.getByTestId('decision-outcome').textContent).toBe('Auto-approved');
      const text = document.body.textContent ?? '';
      for (const expected of ['Maria Santos', '₱150,000.00', '24 months', '₱85,000.00', 'Paolo Tan']) expect(text).toContain(expected);
      const history = screen.getAllByTestId('history-row');
      expect(history).toHaveLength(2);
      expect(history[0].textContent).toContain('APPLICATION_SUBMITTED');
      expect(history[1].textContent).toContain('DECISION_AUTO_APPROVED');
      expect(history[0].textContent).toContain('Loan officer');
      snapshots.push(text);
      view.unmount();
    }
    expect(snapshots[1]).toBe(snapshots[0]);
    // Each load asks the API for the case, never a cache (then who is signed in, to choose the buttons).
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const caseCalls = calls.filter(([url]) => new RegExp(`/cases/${CASE.id}$`).test(url));
    expect(caseCalls).toHaveLength(2);
    for (const [, init] of caseCalls) expect(init.cache).toBe('no-store');
    expect(calls.every(([url]) => new RegExp(`/cases/${CASE.id}$`).test(url) || url.endsWith('/auth/me'))).toBe(true);
  });

  it('D7: console shows the decision with labels', async () => {
    apiAnswers(200, REFERRED);
    render(await CasePage({ params }));
    expect(screen.getByTestId('decision-outcome').textContent).toBe('Referred for review');
    expect(document.body.textContent).toContain('612 (grade C)');
    expect(screen.getAllByTestId('decision-reason').map((r) => r.textContent)).toEqual([
      'Credit score is in the 600 to 699 review band',
      'Thin bureau file: too little credit history to score confidently',
    ]);
    expect(screen.getByTestId('simulated-provider-label').textContent).toBe('Simulated provider data');
    expect(screen.queryByRole('button', { name: 'Run decision' })).toBeNull();
  });

  it('Run decision posts to the API and refreshes the page', async () => {
    const fetchMock = apiAnswers(200, { ...CASE, status: 'SUBMITTED', history: CASE.history.slice(0, 1), decision: null });
    render(await CasePage({ params }));
    expect(document.body.textContent).toContain('Not decided yet.');
    fetchMock.mockImplementation(async () => json(200, CASE));
    fireEvent.click(screen.getByRole('button', { name: 'Run decision' }));
    // U1: it asks first; confirming sends the request.
    fireEvent.click(screen.getByRole('dialog').querySelectorAll('button')[1]);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit];
    expect(url).toBe(`/api/cases/${CASE.id}/decision`);
    expect(init.method).toBe('POST');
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
