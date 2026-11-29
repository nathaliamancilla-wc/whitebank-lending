import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SimulatorControls } from './simulator-controls';

const ITEMS = [
  { name: 'bureau', label: 'Credit bureau', fault: 'none', simulated: true },
  { name: 'kyc-aml', label: 'KYC/AML screening', fault: 'none', simulated: true },
] as const;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('simulator controls by keyboard', () => {
  it('X1: escape leaves a simulator mode unchanged', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<SimulatorControls initial={[...ITEMS]} />);
    const bureau = screen.getByLabelText('Credit bureau mode') as HTMLButtonElement;
    fireEvent.keyDown(bureau, { key: 'ArrowDown' }); // opens on "Working normally"
    fireEvent.keyDown(bureau, { key: 'ArrowDown' }); // moves to "Outage"
    expect(document.getElementById(bureau.getAttribute('aria-activedescendant') ?? '')?.textContent).toContain('Outage (fails at once)');
    fireEvent.keyDown(bureau, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(bureau.value).toBe('none');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('X1: choosing a mode by keyboard sends it to the API', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ name: 'bureau', label: 'Credit bureau', fault: 'timeout', simulated: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    render(<SimulatorControls initial={[...ITEMS]} />);
    const bureau = screen.getByLabelText('Credit bureau mode') as HTMLButtonElement;
    fireEvent.keyDown(bureau, { key: 'Enter' });
    fireEvent.keyDown(bureau, { key: 'ArrowDown' });
    fireEvent.keyDown(bureau, { key: 'ArrowDown' });
    fireEvent.keyDown(bureau, { key: 'Enter' });
    await vi.waitFor(() => expect(bureau.value).toBe('timeout'));
    expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ fault: 'timeout' });
  });
});
