import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StaffRole } from '@/lib/session';

const replace = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace, refresh, push: vi.fn() }) }));

const { landingPathFor, ROLE_LABEL } = await import('@/lib/session');
const { Topbar } = await import('./shell/topbar');
const { Sidebar } = await import('./shell/sidebar');

/** The signed-in header area: the top bar (who, role, sign out) and the menu (links). */
function AppHeader({ user }: { user: { displayName: string; role: StaffRole } }) {
  return (
    <>
      <Topbar user={user} />
      <Sidebar user={user} currentPath="/" />
    </>
  );
}
const { SignInForm } = await import('@/app/sign-in/sign-in-form');

const USERS: { username: string; displayName: string; role: StaffRole; path: string; label: string }[] = [
  { username: 'paolo.tan', displayName: 'Paolo Tan', role: 'LOAN_OFFICER', path: '/queues/referrals', label: 'Loan officer' },
  { username: 'rina.aquino', displayName: 'Rina Aquino', role: 'APPROVER', path: '/queues/approvals', label: 'Approver' },
  { username: 'marco.bautista', displayName: 'Marco Bautista', role: 'LOAN_OPERATIONS', path: '/queues/bookings', label: 'Loan operations' },
];

function respond(status: number, body?: unknown, contentType = 'application/problem+json') {
  return vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': contentType } }));
}

beforeEach(() => {
  replace.mockClear();
  refresh.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('landing by role', () => {
  it('R1: each role lands on its own queue', async () => {
    for (const u of USERS) {
      // Role → path mapping.
      expect(landingPathFor(u.role)).toBe(u.path);
      expect(ROLE_LABEL[u.role]).toBe(u.label);

      // A successful sign-in navigates to the role's queue.
      replace.mockClear();
      vi.stubGlobal('fetch', respond(200, { ...u, id: 'id', landingQueue: u.path.split('/')[2] }, 'application/json'));
      const form = render(<SignInForm disabled={false} expired={false} />);
      fireEvent.input(screen.getByLabelText('Username'), { target: { value: u.username } });
      fireEvent.input(screen.getByLabelText('Password'), { target: { value: 'pw' } });
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      await waitFor(() => expect(replace).toHaveBeenCalledWith(u.path));
      form.unmount();

      // The header shows display name, role label and a sign-out control.
      const header = render(<AppHeader user={{ displayName: u.displayName, role: u.role }} />);
      expect(screen.getByTestId('display-name').textContent).toBe(u.displayName);
      expect(screen.getByTestId('role-label').textContent).toBe(u.label);
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
      header.unmount();
    }
  });
});

describe('sign-out control', () => {
  it('R1: console sign-out really ends the session', async () => {
    // Success: POSTs {} as JSON and goes to sign-in only on 204.
    const ok = respond(204);
    vi.stubGlobal('fetch', ok);
    render(<AppHeader user={{ displayName: 'Paolo Tan', role: 'LOAN_OFFICER' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/sign-in'));
    const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/auth/sign-out');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
    expect(init.body).toBe('{}');
    cleanup();

    // A 415 or a 500 shows an error and stays on the page.
    for (const failure of [
      respond(415, { status: 415, title: 'Unsupported content type', detail: 'This endpoint accepts JSON only.' }),
      respond(500, undefined, 'text/plain'),
    ]) {
      replace.mockClear();
      vi.stubGlobal('fetch', failure);
      render(<AppHeader user={{ displayName: 'Paolo Tan', role: 'LOAN_OFFICER' }} />);
      fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/^Sign-out failed\./));
      expect(replace).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
      cleanup();
    }
  });
});

describe('header links', () => {
  it('R4: only loan officers see the application links', () => {
    for (const u of USERS) {
      const header = render(<AppHeader user={{ displayName: u.displayName, role: u.role }} />);
      const links = screen.queryAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]);
      if (u.role === 'LOAN_OFFICER') {
        expect(links).toEqual(
          expect.arrayContaining([
            ['My applications', '/cases'],
            ['New application', '/cases/new'],
          ]),
        );
      } else {
        expect(screen.queryByText('My applications')).toBeNull();
        expect(screen.queryByText('New application')).toBeNull();
      }
      header.unmount();
    }
  });
});

describe('simulator controls link', () => {
  it('R1: only the testing account sees the Simulator controls link', () => {
    // Changed in add-simulator-admin at Nathalia's request: staff menus no longer show Simulator controls (A-65).
    for (const u of USERS) {
      const header = render(<AppHeader user={{ displayName: u.displayName, role: u.role }} />);
      expect(screen.queryByRole('link', { name: 'Simulator controls' })).toBeNull();
      header.unmount();
    }
    render(<AppHeader user={{ displayName: 'Test Admin', role: 'TEST_ADMIN' }} />);
    expect(screen.getByRole('link', { name: 'Simulator controls' }).getAttribute('href')).toBe('/simulators');
  });
});
