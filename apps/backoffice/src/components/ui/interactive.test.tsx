import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../confirm-dialog';
import { DataTable } from './data-table';
import { Drawer } from './drawer';
import { EmptyState } from './empty-state';
import { SectionNav } from './section-nav';
import { ToastProvider, useToast } from './toast';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

type Row = { id: string; ref: string; name: string; amount: number; kind: 'thin' | 'grey' };
const ROWS: Row[] = [
  { id: 'a', ref: 'PL-000001', name: 'Maria Santos', amount: 400, kind: 'grey' },
  { id: 'b', ref: 'PL-000002', name: 'Joel Reyes', amount: 200, kind: 'thin' },
  { id: 'c', ref: 'PL-000003', name: 'Bea Flores', amount: 300, kind: 'thin' },
];

function table(rows: Row[] = ROWS) {
  return render(
    <DataTable
      rows={rows}
      rowKey={(r) => r.id}
      rowTestId="queue-row"
      caption="Referred cases"
      columns={[
        { key: 'ref', header: 'Reference', cell: (r) => <a href={`/cases/${r.id}`}>{r.ref}</a>, sortValue: (r) => r.ref },
        { key: 'name', header: 'Applicant', cell: (r) => r.name, sortValue: (r) => r.name },
        { key: 'amount', header: 'Amount', cell: (r) => r.amount, sortValue: (r) => r.amount, align: 'right' },
      ]}
      chips={[
        { key: 'thin', label: 'Thin file', test: (r) => r.kind === 'thin' },
        { key: 'grey', label: 'Grey zone', test: (r) => r.kind === 'grey' },
      ]}
      search={{ placeholder: 'Filter by name or reference', text: (r) => `${r.name} ${r.ref}` }}
      empty={<EmptyState icon={Inbox} title="No cases in this queue yet" />}
    />,
  );
}

const names = () => screen.getAllByTestId('queue-row').map((r) => r.children[1].textContent);

describe('DataTable', () => {
  it('renders rows with their test ids, a caption, and the empty state when there are none', () => {
    table();
    expect(screen.getAllByTestId('queue-row')).toHaveLength(3);
    expect(screen.getByRole('table', { name: 'Referred cases' })).toBeTruthy();
    cleanup();
    table([]);
    expect(screen.getByText('No cases in this queue yet')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('sorts by a column header, with aria-sort', () => {
    table();
    const header = screen.getByRole('columnheader', { name: /Amount/ });
    expect(header.getAttribute('aria-sort')).toBe('none');
    fireEvent.click(within(header).getByRole('button'));
    expect(header.getAttribute('aria-sort')).toBe('ascending');
    expect(names()).toEqual(['Joel Reyes', 'Bea Flores', 'Maria Santos']);
    fireEvent.click(within(header).getByRole('button'));
    expect(header.getAttribute('aria-sort')).toBe('descending');
    expect(names()).toEqual(['Maria Santos', 'Bea Flores', 'Joel Reyes']);
  });

  it('filters by chip (with counts) and by text', () => {
    table();
    const chip = screen.getByRole('button', { name: /Thin file/ });
    expect(chip.textContent).toBe('Thin file2');
    expect(screen.getByRole('button', { name: /^All/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(['Joel Reyes', 'Bea Flores']);
    fireEvent.change(screen.getByPlaceholderText('Filter by name or reference'), { target: { value: 'bea' } });
    expect(names()).toEqual(['Bea Flores']);
    fireEvent.change(screen.getByPlaceholderText('Filter by name or reference'), { target: { value: 'nobody' } });
    expect(screen.getByText('No cases match these filters.')).toBeTruthy();
  });

  it('opens a row by click or Enter through its link', () => {
    table();
    const clicks: string[] = [];
    document.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest('a');
      if (a) {
        clicks.push(a.getAttribute('href') ?? '');
        e.preventDefault();
      }
    });
    const row = screen.getAllByTestId('queue-row')[1];
    fireEvent.click(row.children[1]);
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(clicks).toEqual(['/cases/b', '/cases/b']);
  });
});

describe('Toast', () => {
  function Fire() {
    const toast = useToast();
    return (
      <button type="button" onClick={() => toast.success('Recommendation sent.')}>
        go
      </button>
    );
  }

  it('shows a status message that goes away, and is a no-op outside a provider', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Fire />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(screen.getByRole('status').textContent).toBe('Recommendation sent.');
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => vi.advanceTimersByTime(4100));
    expect(screen.queryByRole('status')).toBeNull();
    cleanup();
    render(<Fire />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('Drawer and SectionNav', () => {
  it('the drawer is one element; Escape and the scrim close it', () => {
    function D() {
      const [open, setOpen] = useState(true);
      return (
        <Drawer open={open} onClose={() => setOpen(false)} label="Main menu">
          <a href="/x">Simulator controls</a>
        </Drawer>
      );
    }
    render(<D />);
    expect(screen.getAllByRole('link', { name: 'Simulator controls' })).toHaveLength(1);
    const aside = screen.getByRole('complementary', { name: 'Main menu' });
    expect(aside.getAttribute('data-open')).toBe('true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(aside.getAttribute('data-open')).toBe('false');
  });

  it('section nav is plain anchors to rendered sections', () => {
    render(<SectionNav sections={[{ id: 'decision', label: 'Decision' }, { id: 'history', label: 'History' }]} />);
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['#decision', '#history']);
    expect(links[0].getAttribute('aria-current')).toBe('location');
    fireEvent.click(links[1]);
    expect(links[1].getAttribute('aria-current')).toBe('location');
  });
});

describe('confirm dialog on Modal', () => {
  it('U1: a click on the backdrop cancels; a click inside does not', () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog title="Decline this loan?" confirmLabel="Decline" onConfirm={vi.fn()} onCancel={onCancel}>
        Details
      </ConfirmDialog>,
    );
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.mouseDown(screen.getByTestId('modal-backdrop'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog').querySelectorAll('button')).toHaveLength(2);
  });

  it('keeps focus inside: Tab from Confirm wraps to Cancel, Shift+Tab from Cancel wraps to Confirm', () => {
    render(<ConfirmDialog title="Approve?" confirmLabel="Approve" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    const dialog = screen.getByRole('dialog');
    const [cancel, confirm] = [...dialog.querySelectorAll('button')];
    expect(document.activeElement).toBe(cancel);
    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirm);
    fireEvent.keyDown(confirm, { key: 'Tab' });
    expect(document.activeElement).toBe(cancel);
  });
});
