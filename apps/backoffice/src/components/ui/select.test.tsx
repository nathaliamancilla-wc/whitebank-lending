import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Select, type SelectOption } from './select';

afterEach(cleanup);

const MODES: SelectOption[] = [
  { value: 'none', label: 'Working normally' },
  { value: 'outage', label: 'Outage (fails at once)' },
  { value: 'timeout', label: 'Timeout (no answer)' },
  { value: 'malformed', label: 'Malformed reply' },
];

function Harness({ onChange = () => undefined, initial = 'none', options = MODES }: { onChange?: (v: string) => void; initial?: string; options?: SelectOption[] }) {
  const [value, setValue] = useState(initial);
  return (
    <Select
      aria-label="Credit bureau mode"
      value={value}
      options={options}
      onChange={(v) => {
        setValue(v);
        onChange(v);
      }}
    />
  );
}

const trigger = () => screen.getByRole('combobox', { name: 'Credit bureau mode' }) as HTMLButtonElement;
const key = (el: Element, k: string, extra: object = {}) => fireEvent.keyDown(el, { key: k, ...extra });

describe('Select (custom combobox)', () => {
  it('reads like a native select: label, value, closed by default', () => {
    render(<Harness initial="timeout" />);
    const t = screen.getByLabelText('Credit bureau mode') as HTMLButtonElement;
    expect(t).toBe(trigger());
    expect(t.value).toBe('timeout');
    expect(t.textContent).toBe('Timeout (no answer)');
    expect(t.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('opens by click, chooses by click, and its value follows the change', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    const list = screen.getByRole('listbox');
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual(MODES.map((m) => m.label));
    expect(within(list).getByRole('option', { name: 'Working normally' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(within(list).getByRole('option', { name: 'Outage (fails at once)' }));
    expect(onChange).toHaveBeenCalledWith('outage');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect((screen.getByLabelText('Credit bureau mode') as HTMLButtonElement).value).toBe('outage');
    expect(document.activeElement).toBe(trigger());
  });

  it('opens by keyboard; arrows, Home and End move; Enter chooses', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const t = trigger();
    key(t, 'ArrowDown');
    expect(t.getAttribute('aria-expanded')).toBe('true');
    const active = () => document.getElementById(t.getAttribute('aria-activedescendant') ?? '')?.textContent;
    expect(active()).toBe('Working normally');
    key(t, 'ArrowDown');
    key(t, 'ArrowDown');
    expect(active()).toBe('Timeout (no answer)');
    key(t, 'End');
    expect(active()).toBe('Malformed reply');
    key(t, 'ArrowDown'); // stays on the last
    expect(active()).toBe('Malformed reply');
    key(t, 'Home');
    expect(active()).toBe('Working normally');
    key(t, 'ArrowDown');
    key(t, 'Enter');
    expect(onChange).toHaveBeenCalledWith('outage');
    expect(t.getAttribute('aria-expanded')).toBe('false');
    expect(t.value).toBe('outage');
  });

  it('X1: Escape closes without changing anything', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const t = trigger();
    key(t, 'Enter');
    key(t, 'ArrowDown');
    key(t, 'Escape');
    expect(t.getAttribute('aria-expanded')).toBe('false');
    expect(onChange).not.toHaveBeenCalled();
    expect(t.value).toBe('none');
  });

  it('type-ahead jumps to the next option starting with the typed letter', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const t = trigger();
    key(t, 'm'); // closed: opens on the match
    expect(document.getElementById(t.getAttribute('aria-activedescendant') ?? '')?.textContent).toBe('Malformed reply');
    key(t, ' ');
    expect(onChange).toHaveBeenCalledWith('malformed');
  });

  it('closes on a press outside, with no change', () => {
    const onChange = vi.fn();
    render(
      <div>
        <Harness onChange={onChange} />
        <p>outside</p>
      </div>,
    );
    fireEvent.click(trigger());
    fireEvent.mouseDown(screen.getByText('outside'));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('inside a <label>: found by the label, closest("label") is that label, and picking an option does not reopen it', () => {
    const onChange = vi.fn();
    function Labelled() {
      const [value, setValue] = useState('');
      return (
        <label>
          <span id="applicant-label">Applicant</span>
          <Select
            labelledBy="applicant-label"
            placeholder="Choose an applicant"
            value={value}
            onChange={(v) => {
              setValue(v);
              onChange(v);
            }}
            options={[
              { value: 'a1', label: 'Maria Santos (born 1992-05-14)' },
              { value: 'a2', label: 'Joel Reyes (born 1999-03-02)' },
            ]}
          />
          <span>Synthetic data: demo applicants only</span>
        </label>
      );
    }
    render(<Labelled />);
    const t = screen.getByLabelText(/^Applicant/) as HTMLButtonElement;
    expect(t.getAttribute('role')).toBe('combobox');
    expect(t.closest('label')?.textContent).toContain('Synthetic data: demo applicants only');
    expect(t.value).toBe('');
    fireEvent.click(t);
    fireEvent.click(screen.getByRole('option', { name: 'Joel Reyes (born 1999-03-02)' }));
    expect(onChange).toHaveBeenCalledWith('a2');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(t.value).toBe('a2');
    expect(t.textContent).toBe('Joel Reyes (born 1999-03-02)');
  });

  it('long lists get a search box that filters the options', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ value: `v${i}`, label: `Option ${i}` }));
    render(<Harness options={many} initial="v0" />);
    fireEvent.click(trigger());
    const search = screen.getByRole('combobox', { name: 'Search options' });
    expect(document.activeElement).toBe(search);
    fireEvent.change(search, { target: { value: '7' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Option 7']);
    key(search, 'Enter');
    expect(trigger().value).toBe('v7');
  });
});
