import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANDREA, APPROVED_CASE, MARCO, PAOLO, SIGNED_CASE } from './test-fixtures';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));
const { OfferSection } = await import('./offer-section');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockClear();
});

describe('offer section', () => {
  it('U1: accepting the offer asks for confirmation first', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    render(<OfferSection loanCase={APPROVED_CASE} viewer={PAOLO} />);

    fireEvent.click(screen.getByRole('button', { name: 'Accept offer and e-sign' }));
    expect(screen.getByRole('dialog').textContent).toContain('₱150,000.00 for 24 months');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Accept offer and e-sign' }));
    fireEvent.click(screen.getByRole('dialog').querySelectorAll('button')[1]);
    await waitFor(() => expect(refresh).toHaveBeenCalled()); // the page re-reads the case, now Signed
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(`/api/cases/${APPROVED_CASE.id}/offer/acceptance`);
  });

  it('U1: accepting the offer says it cannot be undone', () => {
    render(<OfferSection loanCase={APPROVED_CASE} viewer={PAOLO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Accept offer and e-sign' }));
    expect(screen.getByRole('dialog').textContent).toContain('This cannot be undone.');
  });

  it('U1: declining the offer says it cannot be undone', () => {
    render(<OfferSection loanCase={APPROVED_CASE} viewer={PAOLO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Decline offer' }));
    expect(screen.getByRole('dialog').textContent).toContain('This cannot be undone.');
  });

  it('U3: the borrower panel says it is simulated', () => {
    render(<OfferSection loanCase={APPROVED_CASE} viewer={PAOLO} />);
    expect(screen.getByTestId('simulated-borrower-label').textContent).toBe('Simulated borrower action');
    const text = screen.getByTestId('offer').textContent ?? '';
    for (const expected of ['₱150,000.00', '24 months', '1.2% per month', '₱43,200.00', '₱193,200.00']) expect(text).toContain(expected);
  });

  it('U4: offer figures line up', () => {
    render(<OfferSection loanCase={APPROVED_CASE} viewer={PAOLO} />);
    const tiles = within(screen.getByTestId('offer-figures')).getAllByTestId('stat-tile');
    expect(tiles.map((t) => [t.querySelector('dt')?.textContent, t.querySelector('dd')?.textContent])).toEqual([
      ['Amount', '₱150,000.00'],
      ['Tenor', '24 months'],
      ['Interest', '₱43,200.00'],
      ['Total repayable', '₱193,200.00'],
    ]);
    for (const t of tiles) expect(t.querySelector('dd')?.className).toContain('whitespace-nowrap');
  });

  it('B5: the console shows the estimated monthly installment', () => {
    const offer = { ...APPROVED_CASE.offer!, monthlyInstallmentCentavos: 805_000, lastInstallmentCentavos: 805_000 };
    render(<OfferSection loanCase={{ ...APPROVED_CASE, offer }} viewer={PAOLO} />);
    const tile = within(screen.getByTestId('offer-figures')).getAllByTestId('stat-tile')[4];
    expect(tile.querySelector('dt')?.textContent).toBe('Est. monthly installment');
    expect(tile.querySelector('dd')?.textContent).toBe('₱8,050.00'); // equal installments: no "last" line
    cleanup();
    const joel = { ...APPROVED_CASE.offer!, monthlyInstallmentCentavos: 525_333, lastInstallmentCentavos: 525_345 };
    render(<OfferSection loanCase={{ ...APPROVED_CASE, offer: joel }} viewer={PAOLO} />);
    expect(within(screen.getByTestId('offer-figures')).getAllByTestId('stat-tile')[4].textContent).toContain('last installment ₱5,253.45');
    cleanup();
    // An older API sends no estimate: the four figures still show (A-80).
    render(<OfferSection loanCase={APPROVED_CASE} viewer={PAOLO} />);
    expect(within(screen.getByTestId('offer-figures')).getAllByTestId('stat-tile')).toHaveLength(4);
  });

  it('shows no borrower panel to other users or once signed, and shows the signature', () => {
    for (const viewer of [ANDREA, MARCO]) {
      render(<OfferSection loanCase={APPROVED_CASE} viewer={viewer} />);
      expect(screen.queryByTestId('borrower-panel')).toBeNull();
      cleanup();
    }
    render(<OfferSection loanCase={SIGNED_CASE} viewer={PAOLO} />);
    expect(screen.queryByTestId('borrower-panel')).toBeNull();
    expect(screen.getByTestId('offer-acceptance').textContent).toContain('SIM-ENV-0123456789');
  });

  it('U2: an e-signature outage shows the API message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ status: 503, detail: 'The e-signature service is unavailable. Try again.' }), { status: 503, headers: { 'content-type': 'application/problem+json' } })));
    render(<OfferSection loanCase={APPROVED_CASE} viewer={PAOLO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Accept offer and e-sign' }));
    fireEvent.click(screen.getByRole('dialog').querySelectorAll('button')[1]);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('The e-signature service is unavailable. Try again.'));
    expect(refresh).not.toHaveBeenCalled();
  });
});
