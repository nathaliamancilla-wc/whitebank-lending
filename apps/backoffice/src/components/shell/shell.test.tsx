import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StaffRole } from '@/lib/session';

let pathname = '/queues/referrals';
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
  redirect: vi.fn(),
  notFound: vi.fn(),
  unstable_rethrow: vi.fn(),
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }));

const { StaffShell } = await import('../staff-shell');
const { Breadcrumbs } = await import('./page-header');
const { Sidebar } = await import('./sidebar');
const { queueTrail } = await import('./nav-config');
const { GettingStarted } = await import('./getting-started');

const USERS: Record<StaffRole, { id: string; displayName: string; role: StaffRole; landingQueue: string | null }> = {
  LOAN_OFFICER: { id: 'u-paolo', displayName: 'Paolo Tan', role: 'LOAN_OFFICER', landingQueue: 'referrals' },
  APPROVER: { id: 'u-rina', displayName: 'Rina Aquino', role: 'APPROVER', landingQueue: 'approvals' },
  LOAN_OPERATIONS: { id: 'u-marco', displayName: 'Marco Bautista', role: 'LOAN_OPERATIONS', landingQueue: 'bookings' },
  TEST_ADMIN: { id: 'u-admin', displayName: 'Test Admin', role: 'TEST_ADMIN', landingQueue: null },
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** The API: the user for /auth/me, and `queue` for their queue. */
function api(role: StaffRole, queue: () => Promise<Response>) {
  const fetchMock = vi.fn(async (url: string) => (String(url).endsWith('/auth/me') ? json(200, USERS[role]) : queue()));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function renderShell(role: StaffRole, queue: () => Promise<Response> = async () => json(200, { items: [], count: 0 })) {
  const fetchMock = api(role, queue);
  render(await StaffShell({ children: <p>page</p> }));
  return fetchMock;
}

/** The menu as "Group: item, item" lines. */
function menu(): string[] {
  const nav = screen.getByRole('navigation', { name: 'Main menu' });
  return [...nav.children].map((group) => {
    const label = group.querySelector('p')?.textContent;
    const items = within(group as HTMLElement)
      .getAllByRole('link')
      .map((a) => a.childNodes[2]?.textContent ?? a.textContent);
    return `${label}: ${items.join(', ')}`;
  });
}

/** An in-memory browser storage (this jsdom has none without a page URL). */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

beforeEach(() => {
  pathname = '/queues/referrals';
  Object.defineProperty(window, 'localStorage', { value: memoryStorage(), configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('app shell and navigation', () => {
  it("R1: a loan officer sees the officer's work", async () => {
    await renderShell('LOAN_OFFICER');
    // Changed in add-simulator-admin at Nathalia's request: staff menus no longer show Simulator controls (A-65).
    expect(menu()).toEqual(['My work: Referrals', 'Applications: My applications, New application']);
    expect(screen.queryByRole('link', { name: 'Simulator controls' })).toBeNull();
    expect(screen.getByTestId('display-name').textContent).toBe('Paolo Tan');
    expect(screen.getByTestId('role-label').textContent).toBe('Loan officer');
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    expect(screen.getByText('page')).toBeTruthy();
  });

  it('R1: an approver sees only the approvals queue', async () => {
    pathname = '/queues/approvals';
    await renderShell('APPROVER');
    expect(menu()).toEqual(['My work: Approvals']); // no Simulator controls (A-65)
    for (const hidden of ['Simulator controls', 'Referrals', 'My applications', 'New application', 'Bookings']) expect(screen.queryByRole('link', { name: new RegExp(hidden) })).toBeNull();
  });

  it('R1: loan operations sees only the bookings queue', async () => {
    pathname = '/queues/bookings';
    await renderShell('LOAN_OPERATIONS');
    expect(menu()).toEqual(['Closing & booking: Bookings']); // no Simulator controls (A-65)
    expect(screen.queryByRole('link', { name: 'Simulator controls' })).toBeNull();
  });

  it('R4: only loan officers see the application links in the menu', async () => {
    for (const role of ['APPROVER', 'LOAN_OPERATIONS'] as const) {
      await renderShell(role);
      expect(screen.queryByText('My applications')).toBeNull();
      expect(screen.queryByText('New application')).toBeNull();
      cleanup();
    }
    await renderShell('LOAN_OFFICER');
    expect(screen.getByRole('link', { name: 'My applications' }).getAttribute('href')).toBe('/cases');
    expect(screen.getByRole('link', { name: 'New application' }).getAttribute('href')).toBe('/cases/new');
  });

  it("R1: the officer's referrals item shows one case", async () => {
    const fetchMock = await renderShell('LOAN_OFFICER', async () => json(200, { items: [{}], count: 1 }));
    expect(screen.getByRole('link', { name: 'Referrals, 1 case' }).getAttribute('href')).toBe('/queues/referrals');
    expect(screen.getByTestId('queue-count').textContent).toBe('1');
    expect((fetchMock.mock.calls as unknown as [string][]).map(([u]) => u.replace(/^.*:\d+/, ''))).toEqual(['/auth/me', '/queues/referrals']);
  });

  it('U2: the menu works when the count cannot be read', async () => {
    for (const failing of [async () => Promise.reject(new TypeError('network down')), async () => json(500, { status: 500, detail: 'x' })]) {
      await renderShell('LOAN_OFFICER', failing);
      expect(screen.getByRole('link', { name: 'Referrals' }).getAttribute('href')).toBe('/queues/referrals');
      expect(screen.queryByTestId('queue-count')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByText('page')).toBeTruthy();
      cleanup();
    }
  });

  it('R1: a case page shows where the user is', () => {
    render(
      <>
        <Sidebar user={{ role: 'LOAN_OFFICER' }} currentPath="/cases/3b7c1f0e-2a4d-4e6f-8a1b-2c3d4e5f6a7b" />
        <Breadcrumbs trail={queueTrail('LOAN_OFFICER', 'PL-000001')} />
      </>,
    );
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(crumbs.textContent).toBe('My work/Referrals/PL-000001');
    expect(within(crumbs).getByRole('link', { name: 'Referrals' }).getAttribute('href')).toBe('/queues/referrals');
    const current = document.querySelectorAll('nav[aria-label="Main menu"] [aria-current]');
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toBe('Referrals');
    cleanup();
    render(<Sidebar user={{ role: 'LOAN_OFFICER' }} currentPath="/cases/new" />);
    const now = document.querySelectorAll('nav[aria-label="Main menu"] [aria-current="page"]');
    expect([...now].map((a) => a.textContent)).toEqual(['New application']);
  });

  it('R1: the testing account sees only testing tools', async () => {
    // Changed in add-simulator-admin at Nathalia's request: staff menus no longer show Simulator controls (A-65).
    pathname = '/simulators';
    const fetchMock = await renderShell('TEST_ADMIN');
    // "Audit log" added by add-audit-log-and-alerts (spec delta; A-68 amended).
    expect(menu()).toEqual(['Testing: Simulator controls, Audit log, All cases']);
    expect(screen.getByRole('link', { name: 'Simulator controls' }).getAttribute('href')).toBe('/simulators');
    expect(screen.getByRole('link', { name: 'Audit log' }).getAttribute('href')).toBe('/audit-log');
    expect(screen.getByRole('link', { name: 'All cases' }).getAttribute('href')).toBe('/cases');
    for (const hidden of ['Referrals', 'Approvals', 'Bookings', 'My applications', 'New application']) expect(screen.queryByRole('link', { name: new RegExp(hidden) })).toBeNull();
    expect(screen.getByTestId('display-name').textContent).toBe('Test Admin');
    expect(screen.getByTestId('role-label').textContent).toBe('Test admin');
    // No queue, so no count is asked for.
    expect((fetchMock.mock.calls as unknown as [string][]).map(([u]) => u.replace(/^.*:\d+/, ''))).toEqual(['/auth/me']);
    expect(screen.queryByTestId('queue-count')).toBeNull();
  });

  it("R1: the testing account's case page leads back to All cases", () => {
    render(
      <>
        <Sidebar user={{ role: 'TEST_ADMIN' }} currentPath="/cases/3b7c1f0e-2a4d-4e6f-8a1b-2c3d4e5f6a7b" />
        <Breadcrumbs trail={queueTrail('TEST_ADMIN', 'PL-000001')} />
      </>,
    );
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(crumbs.textContent).toBe('Testing/All cases/PL-000001');
    expect(within(crumbs).getByRole('link', { name: 'All cases' }).getAttribute('href')).toBe('/cases');
    const current = document.querySelectorAll('nav[aria-label="Main menu"] [aria-current]');
    expect([...current].map((a) => a.textContent)).toEqual(['All cases']);
  });
});

describe('getting started', () => {
  it('R1: an approver dismisses getting started', () => {
    const view = render(<GettingStarted role="APPROVER" />);
    expect(screen.getByRole('region', { name: 'Getting started' }).textContent).toContain('Getting started as an approver');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss getting started' }));
    expect(screen.queryByRole('region', { name: 'Getting started' })).toBeNull();
    view.unmount();
    render(<GettingStarted role="APPROVER" />); // a reload
    expect(screen.queryByRole('region', { name: 'Getting started' })).toBeNull();
    cleanup();
    render(<GettingStarted role="LOAN_OFFICER" />); // each role has its own card
    expect(screen.getByRole('region', { name: 'Getting started' })).toBeTruthy();
  });

  it('U2: getting started without browser storage', () => {
    // A browser that refuses storage: reading window.localStorage itself throws.
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
    render(<GettingStarted role="LOAN_OFFICER" />);
    expect(screen.getByRole('region', { name: 'Getting started' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss getting started' }));
    expect(screen.queryByRole('region', { name: 'Getting started' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('notification bell in the shell (add-audit-log-and-alerts D5)', () => {
  it("R1: the bell beside the name counts the role's waiting work", async () => {
    pathname = '/queues/bookings';
    const items = [
      { id: 'b1', reference: 'PL-000001', status: 'SIGNED', stage: 'READY_TO_PREPARE', applicantName: 'Maria Santos', amountCentavos: 1, tenorMonths: 24, preparedBy: null, updatedAt: '2026-11-30T04:00:00.000Z' },
      { id: 'b2', reference: 'PL-000002', status: 'PENDING_BOOKING_CHECK', stage: 'AWAITING_CHECK', applicantName: 'Joel Reyes', amountCentavos: 1, tenorMonths: 36, preparedBy: { id: 'someone-else', displayName: 'Ella Reyes' }, updatedAt: '2026-11-30T04:00:00.000Z' },
    ];
    await renderShell('LOAN_OPERATIONS', async () => json(200, { items, count: 2 }));
    expect(screen.getByRole('button', { name: 'Notifications, 2 cases waiting for you' })).toBeTruthy();
    expect(screen.getByTestId('bell-count').textContent).toBe('2');
  });

  it('R1: the testing account has no bell', async () => {
    pathname = '/simulators';
    await renderShell('TEST_ADMIN');
    expect(screen.queryByTestId('notification-bell')).toBeNull();
  });

  it("R5: the shell does not ask the maker to check their own booking", async () => {
    pathname = '/queues/bookings';
    const items = [
      { id: 'b3', reference: 'PL-000003', status: 'PENDING_BOOKING_CHECK', stage: 'AWAITING_CHECK', applicantName: 'Ana Dizon', amountCentavos: 1, tenorMonths: 12, preparedBy: { id: USERS.LOAN_OPERATIONS.id, displayName: 'Marco Bautista' } /* the signed-in user is the maker */, updatedAt: '2026-11-30T04:00:00.000Z' },
    ];
    await renderShell('LOAN_OPERATIONS', async () => json(200, { items, count: 1 }));
    expect(screen.getByRole('button', { name: 'Notifications, 0 cases waiting for you' })).toBeTruthy();
    expect(screen.queryByTestId('bell-count')).toBeNull();
  });

  it('U2: the bell is quiet when the queue cannot be read', async () => {
    pathname = '/queues/approvals';
    await renderShell('APPROVER', async () => json(500, { status: 500, detail: 'x', requestId: 'r' }));
    expect(screen.getByRole('button', { name: 'Notifications: your waiting work could not be loaded' })).toBeTruthy();
    expect(screen.queryByTestId('bell-count')).toBeNull();
    expect(screen.getByText('page')).toBeTruthy(); // the page still loads
  });
});

