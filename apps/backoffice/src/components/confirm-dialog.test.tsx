import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }) }));

const { ConfirmDialog } = await import('./confirm-dialog');
const { ActionButton } = await import('@/app/cases/[id]/action-button');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockClear();
});

describe('confirm dialog (U1)', () => {
  it('Cancel and Escape send nothing; Confirm calls once', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog title="Approve?" confirmLabel="Approve" onConfirm={onConfirm} onCancel={onCancel}>
        Details
      </ConfirmDialog>,
    );
    expect(screen.getByRole('dialog').textContent).toContain('Approve?');
    expect(document.activeElement?.textContent).toBe('Cancel'); // Enter never confirms by accident
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('the action button is disabled while its request is in flight, then refreshes', async () => {
    let release: (r: Response) => void = () => undefined;
    const fetchMock = vi.fn(() => new Promise<Response>((r) => (release = r)));
    vi.stubGlobal('fetch', fetchMock);
    render(<ActionButton caseId="c1" action="booking/approval" label="Approve booking" title="Approve?" description="x" />);
    fireEvent.click(screen.getByRole('button', { name: 'Approve booking' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog.querySelectorAll('button')[1]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect((dialog.querySelectorAll('button')[1] as HTMLButtonElement).disabled).toBe(true);
    release(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/cases/c1/booking/approval');
    expect(init).toMatchObject({ method: 'POST', body: '{}' });
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });
});
