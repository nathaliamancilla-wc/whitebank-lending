import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CaseView, DecisionView, ReferralView } from '@/lib/cases';
import type { StaffUser } from '@/lib/session';
import { ANDREA, APPROVED_CASE, MARCO, PAOLO, RINA } from './test-fixtures';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));
const { ReferralSection } = await import('./referral-section');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockClear();
});

const APPROVER_RINA: StaffUser = { ...RINA, authorityCentavos: 100_000_000, allowedGrades: ['A', 'B', 'C'] };
const JOSE: StaffUser = { ...RINA, id: 'u-jose', username: 'jose.santos', displayName: 'Jose Santos', authorityCentavos: 20_000_000, allowedGrades: ['A', 'B', 'C'] };

const DECISION = (grade: string | null, reasons: { code: string; label: string }[]): DecisionView => ({
  outcome: 'REFERRED',
  score: grade ? 612 : null,
  grade,
  dtiPercent: '27.2',
  reasons,
  ruleResults: [],
  providers: { bureau: 'answered', kycAml: 'answered', core: 'answered' },
  providerData: { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 500_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 6, stableSalaryInflow: true } },
  rulesetVersion: 'ruleset-v1',
  scorecardVersion: 'scorecard-v1',
  decidedAt: '2026-11-28T07:00:00.000Z',
  replay: { identical: true },
  simulated: true,
});
const JOEL_REASONS = [
  { code: 'SCORE_GREY_ZONE', label: 'Credit score is in the 600 to 699 review band' },
  { code: 'THIN_FILE', label: 'Thin bureau file: too little credit history to score confidently' },
];
const REFERRAL: ReferralView = {
  automatedRecommendation: { kind: 'APPROVE_AS_REQUESTED', amountCentavos: 20_000_000, tenorMonths: 36 },
  approvableGrade: true,
  canDecideAgain: false,
  recommendation: null,
  decision: null,
};
const JOEL_REFERRED: CaseView = {
  ...APPROVED_CASE,
  status: 'REFERRED',
  applicant: { id: 'a2', fullName: 'Joel Reyes', birthDate: '1999-03-02' },
  amountCentavos: 20_000_000,
  tenorMonths: 36,
  decision: DECISION('C', JOEL_REASONS),
  referral: REFERRAL,
  offer: null,
  bookingChecklist: null,
};
const MARIA_PENDING: CaseView = {
  ...JOEL_REFERRED,
  status: 'PENDING_APPROVAL',
  applicant: { id: 'a1', fullName: 'Maria Santos', birthDate: '1992-05-14' },
  amountCentavos: 40_000_000,
  tenorMonths: 24,
  decision: DECISION('B', [{ code: 'AMOUNT_ABOVE_AUTO_LIMIT', label: 'Amount is above the ₱300,000 auto-approval limit' }]),
  referral: {
    ...REFERRAL,
    automatedRecommendation: { kind: 'APPROVE_AS_REQUESTED', amountCentavos: 40_000_000, tenorMonths: 24 },
    recommendation: {
      kind: 'APPROVE_AS_REQUESTED',
      amountCentavos: 40_000_000,
      tenorMonths: 24,
      overrideReason: null,
      rationale: null,
      recommendedBy: { id: PAOLO.id, displayName: 'Paolo Tan' },
      recommendedAt: '2026-11-28T07:05:00.000Z',
    },
  },
};

const okFetch = () => vi.fn(async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
/** Picks an override reason in the Override reason combobox: open the list, click that option. */
const chooseReason = (label: string) => {
  fireEvent.click(screen.getByLabelText('Override reason'));
  fireEvent.click(screen.getByRole('option', { name: label }));
};
/** Picks a decline reason code in the Decline reason combobox. */
const chooseDeclineCode = (label: string) => {
  fireEvent.click(screen.getByLabelText('Decline reason'));
  fireEvent.click(screen.getByRole('option', { name: label }));
};
const confirmIn = () => fireEvent.click(within(screen.getByRole('dialog')).getAllByRole('button')[1]);

const OUTAGE_REFERRED: CaseView = {
  ...JOEL_REFERRED,
  decision: { ...DECISION(null, [{ code: 'BUREAU_UNAVAILABLE', label: 'Credit bureau unavailable: the case needs manual review' }]), outcome: 'REFERRED' },
  referral: { ...REFERRAL, approvableGrade: false, canDecideAgain: true },
};

describe('deciding an outage referral again (X3)', () => {
  it('U1: deciding again asks first', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    render(<ReferralSection loanCase={OUTAGE_REFERRED} viewer={PAOLO} />);
    expect(screen.getByTestId('decide-again').textContent).toContain('A provider was unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Decide again' }));
    expect(screen.getByRole('dialog').textContent).toContain('Decide this case again?');
    expect(fetchMock).not.toHaveBeenCalled();
    confirmIn();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe(`/api/cases/${OUTAGE_REFERRED.id}/decision/rerun`);
  });

  it('U1: cancelling decide again changes nothing', () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    render(<ReferralSection loanCase={OUTAGE_REFERRED} viewer={PAOLO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Decide again' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('R4: only the creating officer sees Decide again', () => {
    render(<ReferralSection loanCase={OUTAGE_REFERRED} viewer={RINA} />);
    expect(screen.queryByRole('button', { name: 'Decide again' })).toBeNull();
    cleanup();
    render(<ReferralSection loanCase={OUTAGE_REFERRED} viewer={ANDREA} />);
    expect(screen.queryByRole('button', { name: 'Decide again' })).toBeNull();
    cleanup();
    render(<ReferralSection loanCase={{ ...OUTAGE_REFERRED, referral: { ...OUTAGE_REFERRED.referral!, canDecideAgain: false } }} viewer={PAOLO} />);
    expect(screen.queryByRole('button', { name: 'Decide again' })).toBeNull();
  });
});

describe('referral review section', () => {
  it('V1: console shows the referral trigger and the recommendation form', () => {
    render(<ReferralSection loanCase={JOEL_REFERRED} viewer={PAOLO} />);
    const triggers = screen.getAllByTestId('referral-trigger').map((li) => li.textContent);
    expect(triggers).toEqual(JOEL_REASONS.map((r) => r.label));
    expect(screen.getByTestId('automated-recommendation').textContent).toContain('Approve as requested: ₱200,000.00 for 36 months');
    const form = screen.getByTestId('recommendation-form');
    for (const label of ['Approve as requested', 'Counter-offer', 'Decline']) expect(within(form).getByLabelText(label)).toBeTruthy();
  });

  it('U1: recommending a counter-offer asks for confirmation first', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    render(<ReferralSection loanCase={JOEL_REFERRED} viewer={PAOLO} />);
    fireEvent.click(screen.getByLabelText('Counter-offer'));
    fireEvent.change(screen.getByLabelText('Counter-offer amount (₱)'), { target: { value: '120,000' } });
    fireEvent.change(screen.getByLabelText('Tenor (months)'), { target: { value: '36' } });
    chooseReason('Thin file: reduce exposure');
    fireEvent.change(screen.getByLabelText('Rationale'), { target: { value: 'Thin file: start with a smaller loan' } });

    fireEvent.click(screen.getByRole('button', { name: 'Submit recommendation' }));
    expect(screen.getByRole('dialog').textContent).toContain('Counter-offer: ₱120,000.00 for 36 months');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Submit recommendation' }));
    confirmIn();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/cases/${JOEL_REFERRED.id}/referral/recommendation`);
    expect(JSON.parse(init.body as string)).toEqual({
      kind: 'COUNTER_OFFER',
      amountCentavos: 12_000_000,
      tenorMonths: 36,
      overrideReasonCode: 'THIN_FILE_REDUCE_EXPOSURE',
      rationale: 'Thin file: start with a smaller loan',
    });
  });

  it('U1: the console asks for a reason before an override is sent', () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    render(<ReferralSection loanCase={JOEL_REFERRED} viewer={PAOLO} />);
    fireEvent.click(screen.getByLabelText('Decline'));
    fireEvent.click(screen.getByRole('button', { name: 'Submit recommendation' }));
    expect(screen.getByTestId('error-reason').textContent).toBe('Choose a reason for this override.');
    expect(screen.getByTestId('error-rationale').textContent).toBe('Explain this override.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('U1: the recommendation dialog says it cannot be changed', () => {
    render(<ReferralSection loanCase={JOEL_REFERRED} viewer={PAOLO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Submit recommendation' }));
    expect(screen.getByRole('dialog').textContent).toContain('You cannot change it after sending.');
  });

  it('V2: an API field error is shown next to its field', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ status: 400, detail: 'Some fields are invalid.', errors: [{ field: 'amountCentavos', messages: ['Counter-offer amount must be between ₱20,000 and the requested amount, in whole pesos.'] }] }), {
            status: 400,
            headers: { 'content-type': 'application/problem+json' },
          }),
      ),
    );
    render(<ReferralSection loanCase={JOEL_REFERRED} viewer={PAOLO} />);
    fireEvent.click(screen.getByLabelText('Counter-offer'));
    fireEvent.change(screen.getByLabelText('Counter-offer amount (₱)'), { target: { value: '250,000' } });
    fireEvent.change(screen.getByLabelText('Tenor (months)'), { target: { value: '36' } });
    chooseReason('Other (see rationale)');
    fireEvent.change(screen.getByLabelText('Rationale'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit recommendation' }));
    confirmIn();
    await waitFor(() => expect(screen.getByTestId('error-amount').textContent).toContain('between ₱20,000 and the requested amount'));
    expect(refresh).not.toHaveBeenCalled();
  });

  it('an ungraded case offers only decline, and the form is absent for others and other statuses', () => {
    render(<ReferralSection loanCase={{ ...JOEL_REFERRED, decision: DECISION(null, []), referral: { ...REFERRAL, approvableGrade: false } }} viewer={PAOLO} />);
    expect((screen.getByLabelText('Approve as requested') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Decline') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByTestId('decline-only')).toBeTruthy();
    cleanup();
    for (const viewer of [ANDREA, MARCO, APPROVER_RINA]) {
      render(<ReferralSection loanCase={JOEL_REFERRED} viewer={viewer} />);
      expect(screen.queryByTestId('recommendation-form')).toBeNull();
      cleanup();
    }
    render(<ReferralSection loanCase={MARIA_PENDING} viewer={PAOLO} />);
    expect(screen.queryByTestId('recommendation-form')).toBeNull();
    expect(screen.queryByTestId('approval-actions')).toBeNull();
    expect(screen.getByTestId('recommendation').textContent).toContain('Approve as requested: ₱400,000.00 for 24 months, by Paolo Tan');
  });
});

describe('approver actions', () => {
  /** The approver's choice cards (polish-case-ui D1): each radio's name starts with its label. */
  const choice = (label: 'Approve' | 'Decline') => screen.queryByRole('radio', { name: new RegExp(`^${label}`) }) as HTMLInputElement | null;

  it('U1: approving asks for confirmation first', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    render(<ReferralSection loanCase={MARIA_PENDING} viewer={APPROVER_RINA} />);
    fireEvent.click(choice('Approve')!);
    fireEvent.click(screen.getByRole('button', { name: 'Approve loan' }));
    expect(screen.getByRole('dialog').textContent).toContain('₱400,000.00 for 24 months');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Approve loan' }));
    confirmIn();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(`/api/cases/${MARIA_PENDING.id}/referral/approval`);
  });

  it('U1: nothing is chosen until the approver chooses', () => {
    render(<ReferralSection loanCase={MARIA_PENDING} viewer={APPROVER_RINA} />);
    expect(choice('Approve')!.checked).toBe(false);
    expect(choice('Decline')!.checked).toBe(false);
    expect(screen.queryByLabelText('Reason for declining')).toBeNull();
    expect(screen.queryByText('Decline reason')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Approve loan' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Decline loan' })).toBeNull();
  });

  it('U1: the approve dialog says the decision is final', () => {
    render(<ReferralSection loanCase={MARIA_PENDING} viewer={APPROVER_RINA} />);
    fireEvent.click(choice('Approve')!);
    fireEvent.click(screen.getByRole('button', { name: 'Approve loan' }));
    const dialog = screen.getByRole('dialog').textContent ?? '';
    expect(dialog).toContain('₱400,000.00 for 24 months');
    expect(dialog).toContain('This decision is final and cannot be edited.');
  });

  it('U1: the decline dialog says the decision is final', () => {
    render(<ReferralSection loanCase={MARIA_PENDING} viewer={APPROVER_RINA} />);
    fireEvent.click(choice('Decline')!);
    chooseDeclineCode('Income does not support the repayments');
    fireEvent.change(screen.getByLabelText('Reason for declining'), { target: { value: 'Income too low for this amount' } });
    fireEvent.click(screen.getByRole('button', { name: 'Decline loan' }));
    const dialog = screen.getByRole('dialog').textContent ?? '';
    expect(dialog).toContain('Income does not support the repayments');
    expect(dialog).toContain('“Income too low for this amount”');
    expect(dialog).toContain('This decision is final and cannot be edited.');
  });

  it('U1: switching the choice keeps the decline reason', () => {
    render(<ReferralSection loanCase={MARIA_PENDING} viewer={APPROVER_RINA} />);
    fireEvent.click(choice('Decline')!);
    chooseDeclineCode('Income does not support the repayments');
    fireEvent.change(screen.getByLabelText('Reason for declining'), { target: { value: 'Income too low for this amount' } });
    fireEvent.click(choice('Approve')!);
    expect(screen.queryByLabelText('Reason for declining')).toBeNull();
    fireEvent.click(choice('Decline')!);
    expect((screen.getByLabelText('Reason for declining') as HTMLTextAreaElement).value).toBe('Income too low for this amount');
    expect(screen.getByLabelText('Decline reason').textContent).toContain('Income does not support the repayments');
    expect((screen.getByRole('button', { name: 'Decline loan' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('V4: Jose sees no Approve button above his authority', () => {
    render(<ReferralSection loanCase={MARIA_PENDING} viewer={JOSE} />);
    expect(screen.queryByRole('button', { name: 'Approve loan' })).toBeNull();
    expect(choice('Approve')).toBeNull();
    expect(screen.getByTestId('approval-blocked').textContent).toContain('above your approval authority of ₱200,000.00');
    expect(choice('Decline')!.checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Decline loan' })).toBeTruthy();
    expect(screen.getByLabelText('Reason for declining')).toBeTruthy();
  });

  it('V3: decline needs a reason before its dialog sends', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    render(<ReferralSection loanCase={MARIA_PENDING} viewer={JOSE} />);
    const decline = screen.getByRole('button', { name: 'Decline loan' }) as HTMLButtonElement;
    expect(decline.disabled).toBe(true);
    // A-72: the code is required too; with it chosen, the reason is what is still missing.
    chooseDeclineCode('Outside lending policy');
    expect(decline.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Reason for declining'), { target: { value: 'Too large for this applicant' } });
    expect(decline.disabled).toBe(false);
    fireEvent.click(decline);
    confirmIn();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/cases/${MARIA_PENDING.id}/referral/decline`);
    expect(JSON.parse(init.body as string)).toEqual({ reasonCode: 'OUTSIDE_POLICY', reason: 'Too large for this applicant' });
  });

  it('U1: declining needs a reason code and a reason before its dialog sends', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);
    render(<ReferralSection loanCase={MARIA_PENDING} viewer={APPROVER_RINA} />);
    // The reason fields appear only once Decline is chosen.
    expect(screen.queryByLabelText('Reason for declining')).toBeNull();
    fireEvent.click(choice('Decline')!);
    const decline = screen.getByRole('button', { name: 'Decline loan' }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText('Reason for declining'), { target: { value: 'Agree: income does not support the loan' } });
    expect(decline.disabled).toBe(true);
    chooseDeclineCode('Income does not support the repayments');
    expect(decline.disabled).toBe(false);
    fireEvent.click(decline);
    expect(fetchMock).not.toHaveBeenCalled();
    confirmIn();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ reasonCode: 'CAPACITY_TO_REPAY', reason: 'Agree: income does not support the loan' });
  });

  it("V3: a declined case shows the approver's reason code label and reason", () => {
    const declined: CaseView = {
      ...MARIA_PENDING,
      status: 'DECLINED',
      referral: {
        ...MARIA_PENDING.referral!,
        decision: {
          outcome: 'DECLINED',
          amountCentavos: null,
          tenorMonths: null,
          grade: null,
          reason: 'Agree: income does not support the loan',
          reasonCode: 'CAPACITY_TO_REPAY',
          reasonLabel: 'Income does not support the repayments',
          decidedBy: { id: 'u-rina', displayName: 'Rina Aquino' },
          decidedAt: '2026-11-28T08:00:00.000Z',
        },
      },
    };
    render(<ReferralSection loanCase={declined} viewer={APPROVER_RINA} />);
    const text = screen.getByTestId('referral-decision').textContent ?? '';
    expect(text).toContain('Declined by Rina Aquino');
    expect(text).toContain('(Income does not support the repayments)');
    expect(text).toContain('“Agree: income does not support the loan”');
  });
});
