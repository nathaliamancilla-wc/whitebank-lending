import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DISBURSED_CASE, ELLA, MARCO, PENDING_CASE, RINA, SIGNED_CASE } from './test-fixtures';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));
const { BookingSection } = await import('./booking-section');
const { LoanAccountSection } = await import('./loan-account-section');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockClear();
});

const okFetch = () => {
  const fetchMock = vi.fn(async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('booking section', () => {
  it('U1: approving a booking asks for confirmation first', async () => {
    const fetchMock = okFetch();
    render(<BookingSection loanCase={PENDING_CASE} viewer={ELLA} />);
    fireEvent.click(screen.getByRole('button', { name: 'Approve booking' }));
    expect(screen.getByRole('dialog').textContent).toContain('simulated core');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Approve booking' }));
    fireEvent.click(screen.getByRole('dialog').querySelectorAll('button')[1]);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(`/api/cases/${PENDING_CASE.id}/booking/approval`);
  });

  it('U1: the maker sees no approve button on their own booking', () => {
    render(<BookingSection loanCase={PENDING_CASE} viewer={MARCO} />);
    expect(screen.getByTestId('maker-waiting').textContent).toContain('waiting for another loan operations user');
    expect(screen.queryByRole('button', { name: 'Approve booking' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject booking' })).toBeNull();
  });

  it('U1: preparing needs every box ticked', async () => {
    const fetchMock = okFetch();
    render(<BookingSection loanCase={SIGNED_CASE} viewer={MARCO} />);
    const prepare = () => screen.getByRole('button', { name: 'Prepare booking' }) as HTMLButtonElement;
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[1]);
    expect(prepare().disabled).toBe(true);
    fireEvent.click(boxes[2]);
    expect(prepare().disabled).toBe(false);
    fireEvent.click(prepare());
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('dialog').querySelectorAll('button')[1]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/cases/${SIGNED_CASE.id}/booking`);
    expect(JSON.parse(init.body as string)).toEqual({ checklist: { decisionComplete: true, offerAccepted: true, documentsSigned: true } });
  });

  it('a rejection needs a reason before the button works, and sends it', async () => {
    const fetchMock = okFetch();
    render(<BookingSection loanCase={PENDING_CASE} viewer={ELLA} />);
    const reject = () => screen.getByRole('button', { name: 'Reject booking' }) as HTMLButtonElement;
    expect(reject().disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Signature date unclear' } });
    fireEvent.click(reject());
    fireEvent.click(screen.getByRole('dialog').querySelectorAll('button')[1]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ reason: 'Signature date unclear' });
  });

  it('other roles see no booking buttons; failed cases offer a retry', () => {
    render(<BookingSection loanCase={SIGNED_CASE} viewer={RINA} />);
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    render(<BookingSection loanCase={{ ...PENDING_CASE, status: 'BOOKING_FAILED' }} viewer={MARCO} />);
    expect(screen.getByRole('button', { name: 'Retry booking' })).toBeTruthy();
    cleanup();
    render(<BookingSection loanCase={{ ...DISBURSED_CASE, status: 'DISBURSEMENT_FAILED', disbursement: null }} viewer={MARCO} />);
    expect(screen.getByRole('button', { name: 'Retry disbursement' })).toBeTruthy();
  });

  it('U3: the loan account and disbursement are labelled simulated', () => {
    render(<LoanAccountSection loanCase={DISBURSED_CASE} />);
    expect(screen.getByTestId('simulated-core-label').textContent).toBe('From the simulated core and disbursement services');
    expect(screen.getByTestId('account-number').textContent).toBe('SIM-PL-ABCDEF0123');
    expect(screen.getAllByTestId('schedule-row')).toHaveLength(24);
    const text = screen.getByTestId('loan-account').textContent ?? '';
    for (const expected of ['₱150,000.00', '₱43,200.00', '₱193,200.00', '₱8,050.00', 'SIM-DSB-0123456789']) expect(text).toContain(expected);
  });
});
