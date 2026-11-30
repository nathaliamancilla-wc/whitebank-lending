import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DISBURSED_CASE, ELLA, MARCO, PENDING_CASE, RINA, SIGNED_CASE } from './test-fixtures';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));
const { BookingSection } = await import('./booking-section');
const { LoanAccountSection } = await import('./loan-account-section');
const { ToastProvider } = await import('@/components/ui/toast');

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

/** The API accepts the action (200) and returns the case in `status`. */
const acceptedWith = (status: string) => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ status }), { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

/** Chooses a booking-check card (Approve or Reject), as the checker must before its button shows (polish-case-ui D2). */
const chooseCheck = (choice: 'Approve' | 'Reject') => fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${choice}`) }));

async function confirmAction(name: string, choice?: 'Approve' | 'Reject') {
  if (choice) chooseCheck(choice);
  fireEvent.click(screen.getByRole('button', { name }));
  fireEvent.click(screen.getByRole('dialog').querySelectorAll('button')[1]);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
}

describe('booking confirmations follow the outcome', () => {
  it('X2: a booking approval that fails at the core is not shown as success', async () => {
    acceptedWith('BOOKING_FAILED');
    render(
      <ToastProvider>
        <BookingSection loanCase={PENDING_CASE} viewer={ELLA} />
      </ToastProvider>,
    );
    await confirmAction('Approve booking', 'Approve');
    const toast = screen.getByRole('status');
    expect(toast.getAttribute('data-tone')).toBe('error');
    expect(toast.textContent).toContain('The core did not book the loan');
    expect(toast.textContent).toContain('retry the booking');
    expect(document.body.textContent).not.toMatch(/booked and disbursed/);
  });

  it('X2: a booking approval that disburses says so', async () => {
    acceptedWith('DISBURSED');
    render(
      <ToastProvider>
        <BookingSection loanCase={PENDING_CASE} viewer={ELLA} />
      </ToastProvider>,
    );
    await confirmAction('Approve booking', 'Approve');
    const toast = screen.getByRole('status');
    expect(toast.getAttribute('data-tone')).toBe('success');
    expect(toast.textContent).toBe('Booking approved: the loan is booked and disbursed.');
  });

  it('X2: a booking approval whose disbursement has not finished is not shown as success', async () => {
    acceptedWith('BOOKED');
    render(
      <ToastProvider>
        <BookingSection loanCase={PENDING_CASE} viewer={ELLA} />
      </ToastProvider>,
    );
    await confirmAction('Approve booking', 'Approve');
    const toast = screen.getByRole('status');
    expect(toast.getAttribute('data-tone')).toBe('error');
    expect(toast.textContent).toContain('the disbursement has not finished');
    expect(document.body.textContent).not.toMatch(/booked and disbursed/);
  });

  it('X2: an unreadable booking reply is not shown as success', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 200 })));
    render(
      <ToastProvider>
        <BookingSection loanCase={PENDING_CASE} viewer={ELLA} />
      </ToastProvider>,
    );
    await confirmAction('Approve booking', 'Approve');
    const toast = screen.getByRole('status');
    expect(toast.getAttribute('data-tone')).toBe('error');
    expect(toast.textContent).toBe('The action was recorded, but the case did not reach the expected outcome. Check its status.');
  });

  it('X2: a disbursement retry that fails again is not shown as success', async () => {
    acceptedWith('DISBURSEMENT_FAILED');
    render(
      <ToastProvider>
        <BookingSection loanCase={{ ...DISBURSED_CASE, status: 'DISBURSEMENT_FAILED' }} viewer={ELLA} />
      </ToastProvider>,
    );
    await confirmAction('Retry disbursement');
    const toast = screen.getByRole('status');
    expect(toast.getAttribute('data-tone')).toBe('error');
    expect(toast.textContent).toBe('The disbursement failed again. Retry the disbursement.');
  });
});

describe('booking section', () => {
  it('U1: approving a booking asks for confirmation first', async () => {
    const fetchMock = okFetch();
    render(<BookingSection loanCase={PENDING_CASE} viewer={ELLA} />);
    chooseCheck('Approve');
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
    // No booking-check choice either, so the absence of the buttons is not just "nothing chosen yet".
    expect(screen.queryByRole('radio', { name: /^(Approve|Reject)/ })).toBeNull();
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
    chooseCheck('Reject');
    const reject = () => screen.getByRole('button', { name: 'Reject booking' }) as HTMLButtonElement;
    expect(reject().disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Signature date unclear' } });
    fireEvent.click(reject());
    fireEvent.click(screen.getByRole('dialog').querySelectorAll('button')[1]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ reason: 'Signature date unclear' });
  });

  it('U1: rejecting a booking needs a reason', async () => {
    const fetchMock = okFetch();
    render(<BookingSection loanCase={PENDING_CASE} viewer={ELLA} />);
    // Nothing is chosen at first: no checked radio, no action button, no reason field.
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios).toHaveLength(2);
    expect(radios.some((r) => r.checked)).toBe(false);
    expect(screen.queryByRole('button', { name: 'Approve booking' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject booking' })).toBeNull();
    expect(screen.queryByLabelText('Reason for rejecting')).toBeNull();

    chooseCheck('Reject');
    const reject = screen.getByRole('button', { name: 'Reject booking' }) as HTMLButtonElement;
    expect(reject.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Reason for rejecting'), { target: { value: '   ' } });
    expect(reject.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Reason for rejecting'), { target: { value: 'Signature page missing' } });
    expect(reject.disabled).toBe(false);
    fireEvent.click(reject);
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('dialog').querySelectorAll('button')[1]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/cases/${PENDING_CASE.id}/booking/rejection`);
    expect(JSON.parse(init.body as string)).toEqual({ reason: 'Signature page missing' });
  });

  it('U1: preparing a booking says the checklist cannot be changed', () => {
    render(<BookingSection loanCase={SIGNED_CASE} viewer={MARCO} />);
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Prepare booking' }));
    expect(screen.getByRole('dialog').textContent).toContain('You cannot change the checklist after sending.');
  });

  it('U1: rejecting a booking says it can be prepared again', () => {
    render(<BookingSection loanCase={PENDING_CASE} viewer={ELLA} />);
    chooseCheck('Reject');
    fireEvent.change(screen.getByLabelText('Reason for rejecting'), { target: { value: 'Signature page missing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reject booking' }));
    const dialog = screen.getByRole('dialog').textContent ?? '';
    expect(dialog).toContain('goes back to Signed');
    expect(dialog).toContain('can be prepared again');
  });

  it('U1: switching the check keeps the reject reason', () => {
    render(<BookingSection loanCase={PENDING_CASE} viewer={ELLA} />);
    chooseCheck('Reject');
    fireEvent.change(screen.getByLabelText('Reason for rejecting'), { target: { value: 'Signature page missing' } });
    chooseCheck('Approve');
    expect(screen.queryByLabelText('Reason for rejecting')).toBeNull();
    chooseCheck('Reject');
    expect((screen.getByLabelText('Reason for rejecting') as HTMLTextAreaElement).value).toBe('Signature page missing');
    expect((screen.getByRole('button', { name: 'Reject booking' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('U1: approving a booking says it cannot be undone; retries say they are safe to repeat', () => {
    render(<BookingSection loanCase={PENDING_CASE} viewer={ELLA} />);
    chooseCheck('Approve');
    fireEvent.click(screen.getByRole('button', { name: 'Approve booking' }));
    expect(screen.getByRole('dialog').textContent).toContain('This cannot be undone.');
    cleanup();
    render(<BookingSection loanCase={{ ...PENDING_CASE, status: 'BOOKING_FAILED' }} viewer={MARCO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry booking' }));
    expect(screen.getByRole('dialog').textContent).toContain('can never create a second account');
    cleanup();
    render(<BookingSection loanCase={{ ...DISBURSED_CASE, status: 'DISBURSEMENT_FAILED', disbursement: null }} viewer={MARCO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry disbursement' }));
    expect(screen.getByRole('dialog').textContent).toContain('can never be paid twice');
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
