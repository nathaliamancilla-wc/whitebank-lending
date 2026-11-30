import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(), notFound: vi.fn(), useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

const { default: AuditLogPage } = await import('./page');
const { redirect } = await import('next/navigation');

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });

const ENTRIES = [
  {
    id: '12',
    caseId: 'c5',
    caseReference: 'PL-000005',
    actor: { id: 'u-rina', displayName: 'Rina Aquino', role: 'APPROVER' },
    action: 'REFERRAL_APPROVED',
    fromStatus: 'PENDING_APPROVAL',
    toStatus: 'APPROVED',
    occurredAt: '2026-11-30T04:35:00.000Z',
    requestId: 'req-1',
  },
  {
    id: '3',
    caseId: 'c5',
    caseReference: 'PL-000005',
    actor: { id: 'u-paolo', displayName: 'Paolo Tan', role: 'LOAN_OFFICER' },
    action: 'APPLICATION_SUBMITTED',
    fromStatus: null,
    toStatus: 'SUBMITTED',
    occurredAt: '2026-11-29T01:53:00.000Z',
    requestId: 'req-0',
  },
];

const open = async (params: Record<string, string> = {}) => render((await AuditLogPage({ searchParams: Promise.resolve(params) })) ?? <></>);

beforeEach(() => vi.mocked(redirect).mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('audit log page', () => {
  it('B6: Test Admin reads the audit log in the console', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { items: ENTRIES, nextBefore: null })));
    await open();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Audit log');
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toBe('Testing/Audit log');
    const rows = screen.getAllByTestId('audit-row');
    expect(rows).toHaveLength(2);
    const first = rows[0].textContent ?? '';
    for (const text of ['Nov 30, 2026, 12:35 PM', 'Rina Aquino', 'Approver', 'PL-000005', 'Approved by an approver', 'REFERRAL_APPROVED', 'Pending approval → Approved']) expect(first).toContain(text);
    expect(within(rows[0]).getByRole('link', { name: 'PL-000005' }).getAttribute('href')).toBe('/cases/c5');
    expect(rows[1].textContent).toContain('Application submitted');
    // The limit is said on the page (A-85).
    expect(document.body.textContent).toContain('Sign-ins and simulator switches are not recorded.');
    expect(screen.queryByRole('navigation', { name: 'Audit log pages' })).toBeNull();
  });

  it('B6: Test Admin filters the log in the console', async () => {
    const fetchMock = vi.fn(async () => json(200, { items: [ENTRIES[0]], nextBefore: null }));
    vi.stubGlobal('fetch', fetchMock);
    await open({ actor: 'rina.aquino' });
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(String(url)).toMatch(/\/audit-log\?actor=rina\.aquino$/);
    // The console's Select: its name is "User" plus the current value, so match the start (a selector change only).
    expect((screen.getByRole('combobox', { name: /^User\b/ }) as HTMLButtonElement).value).toBe('rina.aquino');
    expect(screen.getByRole('link', { name: 'Clear' }).getAttribute('href')).toBe('/audit-log');
    expect(screen.getAllByTestId('audit-row')).toHaveLength(1);
  });

  it("B6: the audit filters are the console's choice lists", async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { items: ENTRIES, nextBefore: null })));
    await open();
    const form = screen.getByRole('form', { name: 'Filter the audit log' });
    const user = within(form).getByRole('combobox', { name: /^User\b/ }) as HTMLButtonElement;
    expect(within(form).getByRole('combobox', { name: /^Action\b/ })).toBeTruthy();
    expect(form.querySelector('select')).toBeNull(); // no native dropdowns left
    // Open by keyboard, choose Rina Aquino: the hidden input the form submits carries her username.
    fireEvent.keyDown(user, { key: 'ArrowDown' });
    expect(user.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Rina Aquino (Approver)' }));
    expect(user.value).toBe('rina.aquino');
    expect((form.querySelector('input[type="hidden"][name="actor"]') as HTMLInputElement).value).toBe('rina.aquino');
    expect((form.querySelector('input[type="hidden"][name="action"]') as HTMLInputElement).value).toBe('');
  });

  it('B6: after Clear the filters show their "any" choice again', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { items: ENTRIES, nextBefore: null })));
    const { rerender } = await open({ actor: 'rina.aquino', action: 'REFERRAL_APPROVED' });
    expect((screen.getByRole('combobox', { name: /^User\b/ }) as HTMLButtonElement).value).toBe('rina.aquino');
    // "Clear" is a soft navigation to /audit-log: the same page renders again with no search params.
    rerender((await AuditLogPage({ searchParams: Promise.resolve({}) })) ?? <></>);
    const form = screen.getByRole('form', { name: 'Filter the audit log' });
    expect((within(form).getByRole('combobox', { name: /^User\b/ }) as HTMLButtonElement).value).toBe('');
    expect((form.querySelector('input[type="hidden"][name="actor"]') as HTMLInputElement).value).toBe('');
    expect((form.querySelector('input[type="hidden"][name="action"]') as HTMLInputElement).value).toBe('');
  });

  it('"Older entries" keeps the filters and asks for older entries; "Newest" drops before', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { items: ENTRIES, nextBefore: '3' })));
    await open({ action: 'REFERRAL_APPROVED', before: '40' });
    expect(screen.getByRole('link', { name: 'Older entries' }).getAttribute('href')).toBe('/audit-log?action=REFERRAL_APPROVED&before=3');
    expect(screen.getByRole('link', { name: 'Newest' }).getAttribute('href')).toBe('/audit-log?action=REFERRAL_APPROVED');
  });

  it('P4: a mistyped filter in the console shows its field error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(400, { status: 400, detail: 'Some fields are invalid.', requestId: 'req-9', errors: [{ field: 'caseReference', messages: ['Case reference must look like PL-000005.'] }] })),
    );
    await open({ case: '12345' });
    expect(screen.getByTestId('error-case').textContent).toBe('Case reference must look like PL-000005.');
    expect((screen.getByRole('textbox', { name: /Case/ }) as HTMLInputElement).value).toBe('12345');
    expect(screen.queryAllByTestId('audit-row')).toHaveLength(0);
    expect(document.body.textContent).not.toContain('could not be loaded');
  });

  it('U2: a refused filter the page cannot place still says so', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(400, { status: 400, detail: 'Some fields are invalid.', requestId: 'req-7', errors: [{ field: 'limit', messages: ['Limit must be a whole number from 1 to 100.'] }] })));
    await open({ case: 'PL-000005' });
    expect(screen.getByTestId('filter-error').textContent).toContain('These filters could not be applied');
    expect(screen.getByTestId('filter-error').textContent).toContain('req-7');
  });

  it('a filter value from the address that is not in the list stays selected', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { items: [], nextBefore: null })));
    await open({ action: 'SOME_NEW_CODE', actor: 'new.user' });
    expect((screen.getByRole('combobox', { name: /^Action\b/ }) as HTMLButtonElement).value).toBe('SOME_NEW_CODE');
    expect((screen.getByRole('combobox', { name: /^User\b/ }) as HTMLButtonElement).value).toBe('new.user');
  });

  it('U2: an audit log that cannot load says so plainly', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(500, { status: 500, title: 'Internal Server Error', detail: 'QueryFailedError: relation "case_history"', requestId: 'req-0c4e' })));
    await open();
    expect(document.body.textContent).toContain('could not be loaded');
    expect(screen.getByTestId('request-id').textContent).toBe('req-0c4e');
    for (const leaked of ['QueryFailedError', 'case_history']) expect(document.body.textContent).not.toContain(leaked);
  });

  it('R4: a staff user opening the audit log is sent to their queue', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(403, { status: 403, detail: 'Your role does not allow this action.', requestId: 'r' })));
    await open();
    expect(vi.mocked(redirect)).toHaveBeenCalledWith('/');
    expect(screen.queryAllByTestId('audit-row')).toHaveLength(0);
  });
});
