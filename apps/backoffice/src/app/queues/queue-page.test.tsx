import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ notFound: vi.fn(), redirect: vi.fn(), usePathname: () => '/queues/approvals', useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'approver-token' }) }) }));

const { default: QueuePage } = await import('./[queue]/page');
const { RouteError } = await import('@/components/route-states');
const { redirect } = await import('next/navigation');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const RINA = { id: 'u-rina', username: 'rina.aquino', displayName: 'Rina Aquino', role: 'APPROVER', authorityCentavos: 100_000_000, allowedGrades: ['A', 'B', 'C'], landingQueue: 'approvals' };
const refused = () => new Response(JSON.stringify({ status: 403, detail: 'Your role does not allow this action.' }), { status: 403, headers: { 'content-type': 'application/problem+json' } });

describe('queue page for another role', () => {
  it("R4: another role's queue sends the user to their own queue", async () => {
    vi.mocked(redirect).mockClear();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).endsWith('/auth/me') ? new Response(JSON.stringify(RINA), { status: 200, headers: { 'content-type': 'application/json' } }) : refused())));
    render((await QueuePage({ params: Promise.resolve({ queue: 'referrals' }) })) ?? <></>);
    expect(vi.mocked(redirect)).toHaveBeenCalledWith('/queues/approvals');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it("R4: if the user's own queue is refused, the page says so instead of looping", async () => {
    vi.mocked(redirect).mockClear();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).endsWith('/auth/me') ? new Response(JSON.stringify(RINA), { status: 200, headers: { 'content-type': 'application/json' } }) : refused())));
    render((await QueuePage({ params: Promise.resolve({ queue: 'approvals' }) })) ?? <></>);
    expect(vi.mocked(redirect)).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Your role does not allow this queue.');
  });
});

describe('unknown queue', () => {
  it('U2: an unknown queue name shows the not-found page', async () => {
    const { notFound } = await import('next/navigation');
    vi.mocked(notFound).mockClear();
    vi.mocked(notFound).mockImplementationOnce(() => {
      throw new Error('NEXT_NOT_FOUND');
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(QueuePage({ params: Promise.resolve({ queue: 'foo' }) })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(vi.mocked(notFound)).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
    // notFound() makes Next render the root not-found page, because no queues/not-found.tsx exists.
    const { existsSync } = await import('node:fs');
    const { join } = await import('node:path');
    expect(existsSync(join(__dirname, 'not-found.tsx'))).toBe(false);
    expect(existsSync(join(__dirname, '..', 'not-found.tsx'))).toBe(true);
    const { default: NotFound } = await import('../not-found');
    render(<NotFound />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Page not found');
    expect(screen.getByRole('link', { name: 'Back to my work' }).getAttribute('href')).toBe('/');
  });
});

describe('queue page failures', () => {
  it('U2: a queue that cannot load shows a plain message', async () => {
    const problem = { type: 'about:blank', title: 'Internal Server Error', status: 500, detail: 'TypeORM QueryFailedError at QueuesService.approvals', requestId: 'req-7f3a9c21' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(problem), { status: 500, headers: { 'content-type': 'application/problem+json' } })));
    const log = vi.spyOn(console, 'error');
    render(await QueuePage({ params: Promise.resolve({ queue: 'approvals' }) }));
    expect(screen.getByRole('heading').textContent).toBe('This queue could not be loaded');
    expect(screen.getByTestId('request-id').textContent).toBe('req-7f3a9c21');
    expect(screen.getByRole('link', { name: 'Back to my work' }).getAttribute('href')).toBe('/');
    const text = document.body.textContent ?? '';
    for (const leaked of ['TypeORM', 'QueryFailedError', 'QueuesService', 'Internal Server Error']) expect(text).not.toContain(leaked);
    expect(log).not.toHaveBeenCalled();
  });

  it('U2: a request ID that is not a plain ID is not shown', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ status: 500, requestId: '<script>x</script>' }), { status: 500, headers: { 'content-type': 'application/problem+json' } })));
    render(await QueuePage({ params: Promise.resolve({ queue: 'approvals' }) }));
    expect(screen.queryByTestId('request-id')).toBeNull();
    expect(document.body.textContent).not.toContain('script');
  });

  it('U2: the last-resort error screen shows the digest, never the message', () => {
    const error = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:4000'), { digest: '2817394023' });
    render(<RouteError error={error} retry={vi.fn()} what="This case" />);
    expect(document.body.textContent).toContain('2817394023');
    expect(document.body.textContent).not.toContain('ECONNREFUSED');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
