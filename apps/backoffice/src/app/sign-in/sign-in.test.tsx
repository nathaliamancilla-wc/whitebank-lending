import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }) }));

const { SignInView } = await import('./sign-in-view');

const REACHABLE = { reachable: true, status: 'ok' } as const;
const UNREACHABLE = { reachable: false, reason: 'API is not reachable' } as const;

function fillAndSubmit(username: string, password: string) {
  fireEvent.input(screen.getByLabelText('Username'), { target: { value: username } });
  fireEvent.input(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('sign-in page', () => {
  beforeEach(() => replace.mockClear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('R1: demo accounts are labelled', () => {
    render(<SignInView health={REACHABLE} demoPassword="demo-pass-123" expired={false} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sign in to WhiteBank Lending');
    fireEvent.click(screen.getByRole('button', { name: 'Demo accounts' })); // the accounts open in a dialog
    const section = screen.getByRole('heading', { name: 'Demo only · synthetic data' }).closest('section') as HTMLElement;
    for (const username of ['paolo.tan', 'andrea.lim', 'rina.aquino', 'jose.santos', 'marco.bautista', 'ella.reyes']) {
      expect(within(section).getByText(username)).toBeTruthy();
    }
    expect(within(section).getByText('demo-pass-123')).toBeTruthy();
    // The testing account is listed apart from the staff (A-67).
    const testing = within(section).getByRole('list', { name: 'Testing account' });
    expect(within(testing).getByText('test.admin')).toBeTruthy();
    expect(within(testing).getByText(/Test Admin · Test admin/)).toBeTruthy();
    const staffList = within(section).getAllByRole('list').find((l) => l !== testing) as HTMLElement;
    expect(within(staffList).queryByText('test.admin')).toBeNull();
  });

  it('P1: console reports the API as reachable', () => {
    // A-62: a reachable API shows no status line; the form is simply usable.
    render(<SignInView health={REACHABLE} demoPassword="x" expired={false} />);
    expect(screen.queryByText(/API reachable|API unreachable/)).toBeNull();
    expect(screen.queryByRole('region', { name: 'System status' })).toBeNull();
    expect((screen.getByLabelText('Username') as HTMLInputElement).closest('fieldset')?.disabled).toBe(false);
  });

  it('P1: console reports the API as unreachable', () => {
    render(<SignInView health={UNREACHABLE} demoPassword="x" expired={false} />);
    expect(screen.getByText(/API unreachable/)).toBeTruthy();
    // Inputs and button sit in a disabled fieldset, so none can be used.
    for (const el of [screen.getByLabelText('Username'), screen.getByLabelText('Password'), screen.getByRole('button', { name: 'Sign in' })]) {
      expect((el as HTMLInputElement).matches(':disabled')).toBe(true);
    }
    expect(screen.getByRole('alert').textContent).toBe('The service is unavailable. Try again later.');
  });

  it('shows the expired-session message when sent back from an expired session', () => {
    render(<SignInView health={REACHABLE} demoPassword="x" expired />);
    expect(screen.getByRole('alert').textContent).toBe('Your session has expired. Please sign in again.');
  });

  it('a wrong password shows the API detail, never the expired message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ status: 401, title: 'Sign-in required', detail: 'Username or password is incorrect.' }), {
          status: 401,
          headers: { 'content-type': 'application/problem+json' },
        }),
      ),
    );
    render(<SignInView health={REACHABLE} demoPassword="x" expired />);
    fillAndSubmit('paolo.tan', 'wrong');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Username or password is incorrect.'));
    expect(screen.queryByText('Your session has expired. Please sign in again.')).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it('a plain-text 500 from the proxy shows "service unavailable"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Internal Server Error', { status: 500, headers: { 'content-type': 'text/plain' } })));
    render(<SignInView health={REACHABLE} demoPassword="x" expired={false} />);
    fillAndSubmit('paolo.tan', 'whatever');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('The service is unavailable. Try again later.'));
  });

  it('sends the sign-in as JSON to the console proxy', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 401, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    render(<SignInView health={REACHABLE} demoPassword="x" expired={false} />);
    fillAndSubmit('paolo.tan', 'pw');
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/auth/sign-in');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual({ username: 'paolo.tan', password: 'pw' });
  });
});
