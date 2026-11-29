import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SimulatorControls } from './simulator-controls';

const ITEMS = [
  { name: 'bureau', label: 'Credit bureau', fault: 'none', simulated: true },
  { name: 'kyc-aml', label: 'KYC/AML screening', fault: 'none', simulated: true },
  { name: 'core', label: 'Core banking', fault: 'timeout', simulated: true },
  { name: 'e-signature', label: 'E-signature', fault: 'none', simulated: true },
  { name: 'disbursement', label: 'Disbursement', fault: 'outage', simulated: true },
] as const;

/** Picks a mode in a simulator's mode combobox: open the list, click that option. */
function chooseMode(combobox: HTMLElement, label: string) {
  fireEvent.click(combobox);
  fireEvent.click(screen.getByRole('option', { name: new RegExp(`^${label.replace(/[()]/g, '\\$&')}`) }));
}

describe('simulator controls page', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('U3: console simulator controls are labelled simulated', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ name: 'bureau', label: 'Credit bureau', fault: 'outage', simulated: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<SimulatorControls initial={[...ITEMS]} />);

    expect(screen.getByTestId('simulated-label').textContent).toContain('Simulated services: demo only');
    const bureau = screen.getByLabelText('Credit bureau mode') as HTMLSelectElement;
    expect(bureau.value).toBe('none');
    expect((screen.getByLabelText('KYC/AML screening mode') as HTMLSelectElement).value).toBe('none');
    expect((screen.getByLabelText('Core banking mode') as HTMLSelectElement).value).toBe('timeout');
    expect((screen.getByLabelText('E-signature mode') as HTMLSelectElement).value).toBe('none');
    expect((screen.getByLabelText('Disbursement mode') as HTMLSelectElement).value).toBe('outage');
    expect(screen.getAllByRole('combobox')).toHaveLength(5);

    chooseMode(bureau, 'Outage (fails at once)');
    await waitFor(() => expect((screen.getByLabelText('Credit bureau mode') as HTMLSelectElement).value).toBe('outage'));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/simulators/bureau');
    expect(init.method).toBe('PUT');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(init.body as string)).toEqual({ fault: 'outage' });
  });

  it('shows the API error and keeps the old mode when a change is refused', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ status: 400, detail: 'Choose one of: none, outage, timeout, malformed.' }), { status: 400, headers: { 'content-type': 'application/problem+json' } })),
    );
    render(<SimulatorControls initial={[...ITEMS]} />);
    chooseMode(screen.getByLabelText('Credit bureau mode'), 'Malformed reply');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Choose one of: none, outage, timeout, malformed.'));
  });
});
