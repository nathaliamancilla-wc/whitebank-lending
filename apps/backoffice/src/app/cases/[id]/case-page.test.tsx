import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaseView, DecisionView, ReferralView } from '@/lib/cases';
import type { StaffUser } from '@/lib/session';
import { APPROVED_CASE, MARCO, PAOLO, PENDING_CASE, RINA } from './test-fixtures';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ notFound: vi.fn(), redirect: vi.fn(), useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }));

const { default: CasePage } = await import('./page');

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });

/** The API by URL: the case for `/cases/<id>`, the viewer for `/auth/me`; anything else is recorded. */
function api(loanCase: CaseView | Response, viewer: StaffUser) {
  const fetchMock = vi.fn(async (url: string) => {
    if (String(url).endsWith('/auth/me')) return json(200, viewer);
    return loanCase instanceof Response ? loanCase : json(200, loanCase);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function open(loanCase: CaseView | Response, viewer: StaffUser) {
  const fetchMock = api(loanCase, viewer);
  const view = render(await CasePage({ params: Promise.resolve({ id: APPROVED_CASE.id }) }));
  return { fetchMock, view };
}

const DECISION: DecisionView = {
  outcome: 'AUTO_APPROVED',
  score: 746,
  grade: 'A',
  dtiPercent: '16.1',
  reasons: [],
  ruleResults: [
    { rule: 'AGE', label: 'Age on the application date is 21 to 65', result: 'pass' },
    { rule: 'SANCTIONS', label: 'No sanctions or watchlist match', result: 'pass' },
  ],
  providers: { bureau: 'answered', kycAml: 'answered', core: 'answered' },
  providerData: { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 500_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 6, stableSalaryInflow: true } },
  rulesetVersion: 'ruleset-v1',
  scorecardVersion: 'scorecard-v1',
  decidedAt: '2026-11-28T07:00:01.000Z',
  replay: { identical: true },
  simulated: true,
};
const JOEL_REASONS = [
  { code: 'SCORE_GREY_ZONE', label: 'Credit score is in the 600 to 699 review band' },
  { code: 'THIN_FILE', label: 'Thin bureau file: too little credit history to score confidently' },
];
const REFERRAL: ReferralView = { automatedRecommendation: { kind: 'APPROVE_AS_REQUESTED', amountCentavos: 20_000_000, tenorMonths: 36 }, approvableGrade: true, canDecideAgain: false, recommendation: null, decision: null };

const MARIA_APPROVED: CaseView = { ...APPROVED_CASE, decision: DECISION };
const JOEL_REFERRED: CaseView = {
  ...APPROVED_CASE,
  status: 'REFERRED',
  applicant: { id: 'a2', fullName: 'Joel Reyes', birthDate: '1999-03-02' },
  amountCentavos: 20_000_000,
  tenorMonths: 36,
  decision: { ...DECISION, outcome: 'REFERRED', score: 612, grade: 'C', dtiPercent: '27.2', reasons: JOEL_REASONS },
  referral: REFERRAL,
  offer: null,
  bookingChecklist: null,
};
const RAMON_DECLINED: CaseView = {
  ...APPROVED_CASE,
  status: 'AUTO_DECLINED',
  applicant: { id: 'a3', fullName: 'Ramon Cruz', birthDate: '1985-01-01' },
  decision: {
    ...DECISION,
    outcome: 'AUTO_DECLINED',
    score: null,
    grade: null,
    reasons: [{ code: 'SANCTIONS_MATCH', label: 'Sanctions or watchlist match' }],
    ruleResults: [{ rule: 'SANCTIONS', label: 'No sanctions or watchlist match', result: 'fail' }],
  },
  offer: null,
  bookingChecklist: null,
};
const RECOMMENDATION = {
  kind: 'APPROVE_AS_REQUESTED' as const,
  amountCentavos: 40_000_000,
  tenorMonths: 24,
  overrideReason: null,
  rationale: null,
  recommendedBy: { id: PAOLO.id, displayName: 'Paolo Tan' },
  recommendedAt: '2026-11-28T07:05:00.000Z',
};
const MARIA_PENDING: CaseView = {
  ...JOEL_REFERRED,
  status: 'PENDING_APPROVAL',
  applicant: { id: 'a1', fullName: 'Maria Santos', birthDate: '1992-05-14' },
  amountCentavos: 40_000_000,
  tenorMonths: 24,
  decision: { ...DECISION, outcome: 'REFERRED', score: 726, grade: 'B', reasons: [{ code: 'AMOUNT_ABOVE_AUTO_LIMIT', label: 'Amount is above the ₱300,000 auto-approval limit' }] },
  referral: { ...REFERRAL, automatedRecommendation: { kind: 'APPROVE_AS_REQUESTED', amountCentavos: 40_000_000, tenorMonths: 24 }, recommendation: RECOMMENDATION },
};
const APPROVER_RINA: StaffUser = { ...RINA, authorityCentavos: 100_000_000, allowedGrades: ['A', 'B', 'C'] };
const JOSE: StaffUser = { ...RINA, id: 'u-jose', username: 'jose.santos', displayName: 'Jose Santos', authorityCentavos: 20_000_000, allowedGrades: ['A', 'B', 'C'] };

const nextAction = () => screen.getByTestId('next-action');
const stage = (label: string) => within(screen.getByTestId('pipeline')).getByText(label).closest('li') as HTMLElement;
const tone = (testId: string) => screen.getByTestId(testId).getAttribute('data-tone');

beforeEach(() => refresh.mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('case page: run decision (U1)', () => {
  const SUBMITTED: CaseView = { ...APPROVED_CASE, status: 'SUBMITTED', decision: null, offer: null, bookingChecklist: null };

  it('U1: run decision asks first', async () => {
    const { fetchMock } = await open(SUBMITTED, PAOLO);
    fireEvent.click(screen.getByRole('button', { name: 'Run decision' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Run the automated decision?');
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/decision'))).toBe(false);
    fireEvent.click(dialog.querySelectorAll('button')[1]);
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u) === `/api/cases/${APPROVED_CASE.id}/decision`)).toBe(true));
  });

  it('U1: cancelling run decision changes nothing', async () => {
    const { fetchMock } = await open(SUBMITTED, PAOLO);
    const before = fetchMock.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Run decision' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchMock.mock.calls.length).toBe(before);
    expect(screen.getByTestId('case-status').textContent).toBe('Submitted');
    expect(document.body.textContent).toContain('Not decided yet.');
  });
});

describe('case page: load failure', () => {
  it('U2: an unexpected error shows a plain message', async () => {
    const log = vi.spyOn(console, 'error');
    await open(json(500, { status: 500, title: 'Internal Server Error', detail: 'QueryFailedError: relation "loan_case" does not exist', requestId: 'req-0c4e2b19' }), PAOLO);
    expect(screen.getByRole('heading').textContent).toBe('This case could not be loaded');
    expect(screen.getByTestId('request-id').textContent).toBe('req-0c4e2b19');
    expect(screen.getByRole('link', { name: 'Back to my work' }).getAttribute('href')).toBe('/');
    for (const leaked of ['QueryFailedError', 'loan_case', 'Internal Server Error']) expect(document.body.textContent).not.toContain(leaked);
    expect(log).not.toHaveBeenCalled();
  });
});

describe('case page: statuses, outcome and pipeline', () => {
  it('D7: a referred case shows its outcome, grade and reasons', async () => {
    await open(JOEL_REFERRED, PAOLO);
    expect(screen.getByTestId('case-status').textContent).toBe('Referred');
    expect(tone('case-status')).toBe('warn');
    expect(screen.getByTestId('decision-outcome').textContent).toBe('Referred for review');
    expect(tone('decision-outcome')).toBe('warn');
    expect(document.body.textContent).toContain('612 (grade C)');
    expect(document.querySelectorAll('[data-grade="C"]').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('decision-reason').map((r) => r.textContent)).toEqual(JOEL_REASONS.map((r) => r.label));
  });

  it('D7: a long outcome label stays inside its tile', async () => {
    await open(JOEL_REFERRED, PAOLO);
    const outcome = screen.getByTestId('decision-outcome');
    expect(outcome.closest('[data-testid="stat-tile"]')).not.toBeNull();
    expect(outcome.className).toContain('whitespace-normal');
    expect(outcome.className).toContain('max-w-full');
    expect(outcome.className).not.toContain('whitespace-nowrap');
    expect(tone('decision-outcome')).toBe('warn');
  });

  it('D7: an auto-declined case shows its reasons with the negative tone', async () => {
    await open(RAMON_DECLINED, PAOLO);
    expect(screen.getByTestId('case-status').textContent).toBe('Auto-declined');
    expect(tone('case-status')).toBe('bad');
    expect(tone('decision-outcome')).toBe('bad');
    expect(document.body.textContent).toContain('Not scored');
    expect(screen.getAllByTestId('decision-reason').map((r) => r.textContent)).toEqual(['Sanctions or watchlist match']);
  });

  it('A3: an auto-approved case skips review and approval', async () => {
    const texts: string[] = [];
    for (let load = 0; load < 2; load++) {
      const { view } = await open(MARIA_APPROVED, PAOLO);
      expect(screen.getByTestId('case-reference').textContent).toBe('PL-000001');
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Maria Santos');
      expect(screen.getByTestId('case-status').textContent).toBe('Approved');
      for (const t of ['₱150,000.00', '24 months']) expect(document.body.textContent).toContain(t);
      expect(document.querySelector('header [data-grade="A"]')).toBeTruthy();
      expect(['Submitted', 'Decision'].map((s) => stage(s).getAttribute('data-state'))).toEqual(['done', 'done']);
      expect(['Review', 'Approval'].map((s) => stage(s).getAttribute('data-state'))).toEqual(['skipped', 'skipped']);
      expect(stage('Offer & signature').getAttribute('data-state')).toBe('current');
      texts.push(document.body.textContent ?? '');
      view.unmount();
      vi.unstubAllGlobals();
    }
    expect(texts[1]).toBe(texts[0]);
  });

  it('B5: a failed booking shows where it stopped', async () => {
    await open({ ...PENDING_CASE, status: 'BOOKING_FAILED', decision: DECISION }, MARCO);
    expect(screen.getByTestId('case-status').textContent).toBe('Booking failed');
    expect(tone('case-status')).toBe('bad');
    expect(stage('Booking').getAttribute('data-state')).toBe('failed');
    expect(stage('Booking').textContent).toBe('Booking: failed');
  });

  it('B5: a declined case shows where it ended', async () => {
    const declined: CaseView = {
      ...MARIA_PENDING,
      status: 'DECLINED',
      referral: { ...MARIA_PENDING.referral!, decision: { outcome: 'DECLINED', amountCentavos: null, tenorMonths: null, grade: null, reason: 'Too large', reasonCode: 'OUTSIDE_POLICY', reasonLabel: 'Outside lending policy', decidedBy: { id: RINA.id, displayName: 'Rina Aquino' }, decidedAt: '2026-11-28T08:00:00.000Z' } },
    };
    await open(declined, APPROVER_RINA);
    expect(stage('Approval').getAttribute('data-state')).toBe('stopped');
    expect(document.querySelector('[data-testid="pipeline"] [data-state="current"]')).toBeNull();
  });
});

describe('case page: layout', () => {
  it('U4: the case page has no section menu', async () => {
    await open(MARIA_APPROVED, PAOLO);
    expect(screen.queryByRole('navigation', { name: 'Loan file sections' })).toBeNull();
    expect(document.querySelector('a[href="#overview"]')).toBeNull();
    for (const id of ['overview', 'decision', 'offer', 'history']) expect(document.getElementById(id)).not.toBeNull();
    // The header still carries what the bar repeated: reference, applicant and status.
    expect(screen.getByTestId('case-reference').textContent).toBe(MARIA_APPROVED.reference);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Maria Santos');
    expect(screen.getByTestId('case-status').textContent).toBe('Approved');
  });
});

describe('case page: next action', () => {
  it("V1: the officer's next action on a referred case is the recommendation", async () => {
    await open(JOEL_REFERRED, PAOLO);
    expect(nextAction().textContent).toContain('recommend a decision');
    expect(within(nextAction()).getByRole('link').getAttribute('href')).toBe('#referral');
    const referral = document.getElementById('referral') as HTMLElement;
    expect(within(referral).getByTestId('recommendation-form')).toBeTruthy();
    expect(within(referral).getAllByTestId('referral-trigger')).toHaveLength(2);
    expect(within(referral).getByTestId('automated-recommendation').textContent).toContain('Approve as requested: ₱200,000.00 for 36 months');
  });

  it('V4: an approver above authority sees no Approve on the case page', async () => {
    await open(MARIA_PENDING, JOSE);
    expect(nextAction().textContent).toContain('above your approval authority of ₱200,000.00');
    expect(nextAction().textContent).toContain('You can still decline it');
    expect(screen.queryByRole('button', { name: 'Approve loan' })).toBeNull();
    expect(screen.queryByRole('radio', { name: /^Approve/ })).toBeNull();
    expect((screen.getByRole('radio', { name: /^Decline/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Decline loan' })).toBeTruthy();
    cleanup();
    await open(MARIA_PENDING, APPROVER_RINA);
    fireEvent.click(screen.getByRole('radio', { name: /^Approve/ }));
    expect(screen.getByRole('button', { name: 'Approve loan' })).toBeTruthy();
  });

  it("R5: the booking's maker sees no approval on the case page", async () => {
    await open({ ...PENDING_CASE, decision: DECISION }, MARCO); // Marco prepared it
    expect(nextAction().textContent).toContain('Another loan operations user must check it');
    expect(screen.queryByRole('button', { name: 'Approve booking' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject booking' })).toBeNull();
    expect(screen.queryByRole('radio', { name: /^(Approve|Reject)/ })).toBeNull();
  });

  it('R4: a viewer without an action sees none', async () => {
    const approvedByRina: CaseView = {
      ...MARIA_PENDING,
      status: 'APPROVED',
      offer: APPROVED_CASE.offer,
      bookingChecklist: APPROVED_CASE.bookingChecklist,
      referral: { ...MARIA_PENDING.referral!, decision: { outcome: 'APPROVED', amountCentavos: 40_000_000, tenorMonths: 24, grade: 'B', reason: null, reasonCode: null, reasonLabel: null, decidedBy: { id: RINA.id, displayName: 'Rina Aquino' }, decidedAt: '2026-11-28T08:00:00.000Z' } },
    };
    await open(approvedByRina, APPROVER_RINA);
    expect(nextAction().textContent).toContain('No action for your role at this stage.');
    expect(within(nextAction()).queryByRole('link')).toBeNull();
    for (const name of ['Approve loan', 'Decline loan', 'Accept offer and e-sign', 'Decline offer', 'Prepare booking', 'Approve booking', 'Reject booking', 'Run decision']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByRole('radio', { name: /^(Approve|Decline|Reject)/ })).toBeNull();
  });
});

describe('case page: the testing account (add-simulator-admin)', () => {
  /** Built directly, not from the fixtures' role ternary: the testing account has no queue (A-68). */
  const ADMIN: StaffUser = { id: 'u-admin', username: 'test.admin', displayName: 'Test Admin', role: 'TEST_ADMIN', authorityCentavos: null, allowedGrades: null, landingQueue: null };
  const SUBMITTED: CaseView = { ...APPROVED_CASE, status: 'SUBMITTED', decision: null, offer: null, bookingChecklist: null };

  it("R4: the testing account's case page has no actions", async () => {
    for (const loanCase of [SUBMITTED, JOEL_REFERRED, { ...PENDING_CASE, decision: DECISION }]) {
      await open(loanCase, ADMIN);
      // The loan file is shown (sections with nothing to show are left out, as for any viewer)...
      for (const id of ['overview', 'decision', 'history']) expect(document.getElementById(id)).not.toBeNull();
      if (loanCase.referral) expect(document.getElementById('referral')).not.toBeNull();
      if (loanCase.bookingChecklist) expect(document.getElementById('booking')).not.toBeNull();
      // ...with no control in any of them.
      for (const name of ['Run decision', 'Recommend', 'Submit recommendation', 'Approve loan', 'Decline loan', 'Accept offer and e-sign', 'Decline offer', 'Prepare booking', 'Approve booking', 'Reject booking']) {
        expect(screen.queryByRole('button', { name })).toBeNull();
      }
      expect(screen.queryByRole('radio', { name: /^(Approve|Decline|Reject)/ })).toBeNull();
      expect(nextAction().textContent).toContain('Testing accounts take no case actions.');
      expect(within(nextAction()).queryByRole('link')).toBeNull();
      cleanup();
    }
  });
});

describe('case page: history', () => {
  it('B6: the history reads in plain language', async () => {
    await open(
      {
        ...JOEL_REFERRED,
        history: [
          { action: 'APPLICATION_SUBMITTED', fromStatus: null, toStatus: 'SUBMITTED', actor: { id: PAOLO.id, displayName: 'Paolo Tan', role: 'LOAN_OFFICER' }, occurredAt: '2026-11-28T07:00:00.000Z', requestId: 'r1' },
          { action: 'DECISION_REFERRED', fromStatus: 'SUBMITTED', toStatus: 'REFERRED', actor: { id: PAOLO.id, displayName: 'Paolo Tan', role: 'LOAN_OFFICER' }, occurredAt: '2026-11-28T07:00:01.000Z', requestId: 'r1' },
        ],
      },
      PAOLO,
    );
    const rows = screen.getAllByTestId('history-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Application submitted');
    expect(rows[0].textContent).toContain('APPLICATION_SUBMITTED');
    expect(rows[1].textContent).toContain('Automated decision: referred for review');
    expect(rows[1].textContent).toContain('Paolo Tan (Loan officer)');
    expect(rows[1].textContent).toContain('Submitted → Referred');
    expect(rows[1].textContent).toContain('DECISION_REFERRED');
    // When, in Manila time (07:00:01Z is 3:00 PM in Manila).
    expect(rows[1].textContent).toContain('Nov 28, 2026, 3:00 PM');
    // The plain-language action leads the row; the recorded code follows as quiet secondary text (polish-case-ui D8).
    for (const row of rows) {
      const text = row.textContent ?? '';
      const code = within(row).getByTestId('history-code');
      expect(text.indexOf(code.textContent ?? '')).toBeGreaterThan(text.indexOf(row.querySelector('div')?.textContent ?? '?'));
      expect(code.className).toContain('text-slate-500');
    }
    expect(rows[0].querySelector('div')?.textContent).toBe('Application submitted');
  });

  it('U3: booking history entries say simulated', async () => {
    const ella = { id: 'u-ella', displayName: 'Ella Reyes', role: 'LOAN_OPERATIONS' as const };
    const entry = (action: string, fromStatus: string, toStatus: string) =>
      ({ action, fromStatus, toStatus, actor: ella, occurredAt: '2026-11-28T09:00:00.000Z', requestId: 'r9' }) as CaseView['history'][number];
    await open(
      {
        ...APPROVED_CASE,
        status: 'DISBURSED',
        history: [entry('BOOKING_FAILED', 'PENDING_BOOKING_APPROVAL', 'BOOKING_FAILED'), entry('LOAN_BOOKED', 'BOOKING_FAILED', 'BOOKED'), entry('LOAN_DISBURSED', 'BOOKED', 'DISBURSED')],
      },
      MARCO,
    );
    const rows = screen.getAllByTestId('history-row').map((r) => r.textContent ?? '');
    expect(rows[0]).toContain('Booking failed at the simulated core');
    expect(rows[0]).toContain('BOOKING_FAILED');
    expect(rows[1]).toContain('Loan booked in the simulated core');
    expect(rows[1]).toContain('LOAN_BOOKED');
    expect(rows[2]).toContain('Loan disbursed (simulated)');
    expect(rows[2]).toContain('LOAN_DISBURSED');
  });
});

describe('case page: location and versions', () => {
  it('R1: a case page shows where the user is', async () => {
    await open(JOEL_REFERRED, PAOLO);
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(crumbs.textContent).toContain('My work');
    expect(within(crumbs).getByRole('link', { name: 'Referrals' }).getAttribute('href')).toBe('/queues/referrals');
    expect(crumbs.textContent).toContain(JOEL_REFERRED.reference);
  });

  it('D8: the decision card names the stored versions', async () => {
    await open({ ...APPROVED_CASE, decision: { ...DECISION, rulesetVersion: 'ruleset-v2', scorecardVersion: 'scorecard-v2' } }, PAOLO);
    const card = document.getElementById('decision') as HTMLElement;
    expect(card.textContent).toContain('ruleset-v2');
    expect(card.textContent).toContain('scorecard-v2');
    expect(card.textContent).not.toMatch(/v1\b/);
  });

  it('D8: the decision card shows an identical replay', async () => {
    await open(MARIA_APPROVED, PAOLO);
    const check = screen.getByTestId('replay-check');
    expect(check.textContent).toContain('Replay check: identical');
    expect(check.textContent).toContain('ruleset-v1 · scorecard-v1');
    expect(check.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe('ok');
  });

  it('D8: the decision card warns when a replay differs', async () => {
    await open({ ...MARIA_APPROVED, decision: { ...DECISION, replay: { identical: false } } }, PAOLO);
    const check = screen.getByTestId('replay-check');
    expect(check.textContent).toContain('does not match');
    expect(check.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe('bad');
  });

  it('U2: a case from an older API still shows its decision', async () => {
    // What an API one deploy behind the console sends (the 30 Nov incident): no replay check,
    // no earlier decisions, no decide-again flag. The page must show less, never fail (A-80).
    const { replay: _replay, ...oldDecision } = JOEL_REFERRED.decision!;
    const { canDecideAgain: _flag, ...oldReferral } = JOEL_REFERRED.referral!;
    const { earlierDecisions: _earlier, ...oldCase } = JOEL_REFERRED;
    const fromOldApi: CaseView = { ...oldCase, status: 'PENDING_APPROVAL', decision: oldDecision, referral: oldReferral };
    await open(fromOldApi, RINA);
    expect(screen.queryByText(/could not be loaded/)).toBeNull();
    const card = document.getElementById('decision') as HTMLElement;
    expect(card.textContent).toContain('612');
    expect(screen.getAllByTestId('decision-reason').map((r) => r.textContent)).toEqual(JOEL_REASONS.map((r) => r.label));
    expect(screen.queryByTestId('replay-check')).toBeNull();
    expect(screen.queryByTestId('earlier-decision')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Decide again' })).toBeNull();
  });

  it('D8: the decision card lists an earlier decision', async () => {
    const earlier = {
      outcome: 'REFERRED' as const,
      reasons: [{ code: 'BUREAU_UNAVAILABLE', label: 'Credit bureau unavailable: the case needs manual review' }],
      rulesetVersion: 'ruleset-v1',
      scorecardVersion: 'scorecard-v1',
      decidedAt: '2026-11-28T06:00:00.000Z',
    };
    await open({ ...MARIA_APPROVED, earlierDecisions: [earlier] }, PAOLO);
    const rows = screen.getAllByTestId('earlier-decision');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Referred');
    expect(rows[0].textContent).toContain('Credit bureau unavailable');
    expect(rows[0].querySelector('time')).not.toBeNull();
  });

  it('V1: the console shows the provider data, labelled simulated', async () => {
    const joelData: DecisionView['providerData'] = {
      bureau: { fileDepth: 'THIN', monthlyObligationsCentavos: 350_000, existingDefault: false, recentMissedPayment: false },
      kycAml: { sanctionsMatch: false },
      core: { yearsAsCustomer: 2, stableSalaryInflow: false },
    };
    await open({ ...JOEL_REFERRED, decision: { ...JOEL_REFERRED.decision!, providerData: joelData } }, PAOLO);
    expect(screen.getByTestId('provider-data-bureau').textContent).toBe('Thin file · ₱3,500.00 a month in obligations · no default · no recent missed payment');
    expect(screen.getByTestId('provider-data-kycAml').textContent).toBe('No sanctions match');
    expect(screen.getByTestId('provider-data-core').textContent).toBe('2 years as a customer · no stable salary inflow');
    expect(screen.getByTestId('simulated-provider-label').textContent).toBe('Simulated provider data');
  });

  it('X1: an unavailable provider shows no data on the case page', async () => {
    const decision = { ...JOEL_REFERRED.decision!, providers: { bureau: 'unavailable', kycAml: 'answered', core: 'answered' } as const };
    await open({ ...JOEL_REFERRED, decision: { ...decision, providerData: { ...decision.providerData, bureau: null } } }, PAOLO);
    expect(screen.queryByTestId('provider-data-bureau')).toBeNull();
    expect(screen.getByTestId('provider-data-kycAml')).toBeTruthy();
    expect(screen.getByTestId('provider-data-core')).toBeTruthy();
  });
});
