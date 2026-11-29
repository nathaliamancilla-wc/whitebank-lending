import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(), notFound: vi.fn(), useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

const { default: MyApplicationsPage } = await import('./cases/page');
const { default: NewApplicationPage } = await import('./cases/new/page');
const { default: SimulatorsPage } = await import('./simulators/page');
const { redirect } = await import('next/navigation');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The API answers 500 problem details whose detail is internal text that must never be shown. */
function apiFails() {
  const problem = { type: 'about:blank', title: 'Something went wrong', status: 500, detail: 'QueryFailedError at CasesService.list', requestId: 'req-5e1d0c3b' };
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(problem), { status: 500, headers: { 'content-type': 'application/problem+json', 'x-request-id': 'req-5e1d0c3b' } })));
}

function expectPlainFailure(heading: string) {
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${heading} could not be loaded`);
  expect(screen.getByTestId('request-id').textContent).toBe('req-5e1d0c3b');
  expect(screen.getByRole('link', { name: 'Back to my work' }).getAttribute('href')).toBe('/');
  expect(document.body.textContent).not.toMatch(/QueryFailedError|CasesService|stack/);
  expect(vi.mocked(redirect)).not.toHaveBeenCalled();
}

describe('console pages that cannot load (design D18)', () => {
  it('U2: My applications that cannot load shows a plain message', async () => {
    apiFails();
    render(await MyApplicationsPage());
    expectPlainFailure('Your applications');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('U2: New application that cannot load shows a plain message', async () => {
    apiFails();
    render(await NewApplicationPage());
    expectPlainFailure('The applicants');
    expect(screen.queryByRole('button', { name: /submit/i })).toBeNull();
  });

  it('U2: Simulator controls that cannot load show a plain message', async () => {
    apiFails();
    render(await SimulatorsPage());
    expectPlainFailure('The simulators');
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
  });
});
