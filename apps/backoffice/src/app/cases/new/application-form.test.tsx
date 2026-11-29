import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }), redirect: vi.fn(), notFound: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }));

const { ApplicationForm } = await import('./application-form');
const { default: NewApplicationPage } = await import('./page');
const { redirect } = await import('next/navigation');

const MARIA = { id: '6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f01', fullName: 'Maria Santos', birthDate: '1992-05-14' };
const AMOUNT_MESSAGE = 'Amount must be between ₱20,000 and ₱500,000, in whole pesos.';

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });
}

/** Picks an applicant in the Applicant combobox by its ID: open the list, click that option. */
function chooseApplicant(id: string) {
  fireEvent.click(screen.getByLabelText(/^Applicant/));
  const option = screen.getAllByRole('option').find((o) => o.getAttribute('data-value') === id);
  if (!option) throw new Error(`No applicant option ${id}`);
  fireEvent.click(option);
}

function fill(values: { applicant?: string; amount?: string; tenor?: string; income?: string }) {
  if (values.applicant !== undefined) chooseApplicant(values.applicant);
  if (values.amount !== undefined) fireEvent.input(screen.getByLabelText('Amount (₱)'), { target: { value: values.amount } });
  if (values.tenor !== undefined) fireEvent.input(screen.getByLabelText('Tenor (months)'), { target: { value: values.tenor } });
  if (values.income !== undefined) fireEvent.input(screen.getByLabelText('Declared monthly income (₱)'), { target: { value: values.income } });
}

const VALID = { applicant: MARIA.id, amount: '150,000', tenor: '24', income: '85,000' };
const submit = () => fireEvent.click(screen.getByRole('button', { name: /Submit application|Submitting/ }));

/** The text shown right under a form field's input. */
function fieldMessage(label: string | RegExp): string {
  return screen.getByLabelText(label).closest('label')?.textContent ?? '';
}

beforeEach(() => {
  push.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('new application form', () => {
  it('U2: out-of-limit amount shows a readable error', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<ApplicationForm applicants={[MARIA]} />);
    fill({ ...VALID, amount: '600,000' });
    submit();
    await waitFor(() => expect(fieldMessage(/^Amount/)).toContain(AMOUNT_MESSAGE));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('U2: API field errors appear next to their fields', async () => {
    const tenorMessage = 'Tenor must be between 6 and 36 months, in whole months.';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(400, { status: 400, detail: 'Some fields are invalid.', errors: [{ field: 'tenorMonths', messages: [tenorMessage] }] })),
    );
    render(<ApplicationForm applicants={[MARIA]} />);
    fill(VALID);
    submit();
    await waitFor(() => expect(fieldMessage(/^Tenor/)).toContain(tenorMessage));
    expect(screen.queryByRole('alert')).toBeNull();
    cleanup();

    const reused = 'This Idempotency-Key was already used for a different application.';
    vi.stubGlobal('fetch', vi.fn(async () => json(422, { status: 422, detail: reused })));
    render(<ApplicationForm applicants={[MARIA]} />);
    fill(VALID);
    submit();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(reused));
    expect(push).not.toHaveBeenCalled();
  });

  it('A1: successful submission opens the new case', async () => {
    const fetchMock = vi.fn(async () => json(201, { id: 'case-123', status: 'APPROVED' }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ApplicationForm applicants={[MARIA]} />);
    fill(VALID);
    submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/cases/case-123'));

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/cases');
    expect(init.method).toBe('POST');
    const headers = new Headers(init.headers);
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('Idempotency-Key')).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    expect(JSON.parse(init.body as string)).toEqual({
      applicantId: MARIA.id,
      amountCentavos: 15_000_000,
      tenorMonths: 24,
      declaredMonthlyIncomeCentavos: 8_500_000,
    });
  });

  it('A1: double-click submits once', async () => {
    let release: (r: Response) => void = () => undefined;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
    vi.stubGlobal('fetch', fetchMock);
    render(<ApplicationForm applicants={[MARIA]} />);
    fill(VALID);
    submit();
    submit();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    submit();
    release(json(201, { id: 'case-1' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/cases/case-1'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    cleanup();

    // After a network error, a retry reuses the same Idempotency-Key.
    const flaky = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockResolvedValueOnce(json(201, { id: 'case-2' }));
    vi.stubGlobal('fetch', flaky);
    render(<ApplicationForm applicants={[MARIA]} />);
    fill(VALID);
    submit();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('The service is unavailable. Try again later.'));
    submit();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/cases/case-2'));
    const keys = flaky.mock.calls.map(([, init]) => new Headers((init as RequestInit).headers).get('Idempotency-Key'));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('U3: synthetic applicant data is labelled', () => {
    render(<ApplicationForm applicants={[MARIA]} />);
    expect(screen.getByTestId('synthetic-label').textContent).toBe('Synthetic data: demo applicants only');
    expect(fieldMessage(/^Applicant/)).toContain('Synthetic data: demo applicants only');
  });

  it('R4: the New application page is refused for other roles', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(403, { status: 403, detail: 'Your role does not allow this action.' })));
    render((await NewApplicationPage()) ?? <></>);
    // Changed in refresh-backoffice-ui at Nathalia's request: a refused role is sent home, not shown a message.
    expect(vi.mocked(redirect)).toHaveBeenCalledWith('/');
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByLabelText('Amount (₱)')).toBeNull();
  });
});
