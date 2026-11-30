import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type CaseStatus, STATUS_LABEL } from '@/lib/cases';
import { pipelineFor } from '@/lib/pipeline';
import { Button } from './button';
import { Callout } from './callout';
import { Card } from './card';
import { EmptyState } from './empty-state';
import { Field, Input, MoneyInput, RadioCard } from './field';
import { DateTime, Facts, Money, Ref } from './format';
import { GradeBadge } from './grade-badge';
import { KpiTile } from './kpi-tile';
import { OutcomePill, Pill, StatusPill } from './pill';
import { StatGrid } from './stat-grid';
import { Stepper } from './stepper';
import { Timeline } from './timeline';

afterEach(cleanup);

describe('display components', () => {
  it('D7: status and outcome pills always show their label, with a tone', () => {
    for (const status of Object.keys(STATUS_LABEL) as CaseStatus[]) {
      const { unmount } = render(<StatusPill status={status} data-testid="pill" />);
      const pill = screen.getByTestId('pill');
      expect(pill.textContent).toBe(STATUS_LABEL[status]);
      expect(pill.getAttribute('data-tone')).toMatch(/^(ok|warn|bad|info)$/);
      unmount();
    }
    render(<OutcomePill outcome="REFERRED" data-testid="outcome" />);
    expect(screen.getByTestId('outcome').textContent).toBe('Referred for review');
    expect(screen.getByTestId('outcome').getAttribute('data-tone')).toBe('warn');
  });

  it('D7: a wrapping pill may break onto another line', () => {
    render(
      <>
        <OutcomePill outcome="REFERRED" wrap data-testid="wrapping" />
        <Pill tone="warn" data-testid="plain">
          Referred for review
        </Pill>
      </>,
    );
    const wrapping = screen.getByTestId('wrapping');
    expect(wrapping.className).toContain('whitespace-normal');
    expect(wrapping.className).toContain('max-w-full');
    expect(wrapping.className).not.toContain('whitespace-nowrap');
    expect(wrapping.getAttribute('data-tone')).toBe('warn');
    expect(screen.getByTestId('plain').className).toContain('whitespace-nowrap');
  });

  it('U4: stat tiles keep each value on one line', () => {
    render(
      <StatGrid
        label="Figures"
        items={[
          { label: 'Amount', value: '₱150,000.00' },
          { label: 'Total repayable', value: '₱193,200.00', sub: 'principal plus interest' },
          { label: 'Outcome', value: <OutcomePill outcome="REFERRED" wrap /> },
        ]}
      />,
    );
    const tiles = screen.getAllByTestId('stat-tile');
    expect(tiles).toHaveLength(3);
    for (const tile of tiles) {
      const [dt, dd] = [tile.querySelector('dt'), tile.querySelector('dd')];
      expect(dt && dd && dt.compareDocumentPosition(dd) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(tiles[0].querySelector('dd')?.className).toContain('whitespace-nowrap');
    expect(tiles[1].querySelector('dd')?.className).toContain('whitespace-nowrap');
    expect(tiles[1].textContent).toContain('principal plus interest');
    // A node value (a pill) wraps on its own; its tile does not force one line.
    expect(tiles[2].querySelector('dd')?.className).not.toContain('whitespace-nowrap');
  });

  it('grade badges name the grade for screen readers, and show — without one', () => {
    const { container, rerender } = render(<GradeBadge grade="C" />);
    expect(container.textContent).toBe('Grade C');
    rerender(<GradeBadge grade={null} />);
    expect(container.textContent).toBe('—Not graded');
  });

  it('A3: the stepper numbers the stages and checks the done ones', () => {
    render(<Stepper stages={pipelineFor('APPROVED', false)} />);
    const steps = screen.getAllByRole('listitem');
    expect(steps.map((s) => s.textContent)).toEqual([
      'Submitted: done',
      'Decision: done',
      'Review: skipped',
      'Approval: skipped',
      '5Offer & signature: current stage',
      '6Booking: not reached',
      '7Disbursed: not reached',
    ]);
    // Done steps draw a check icon instead of their number.
    for (const done of steps.slice(0, 2)) expect(done.querySelector('svg')).not.toBeNull();
    expect(steps[4].getAttribute('aria-current')).toBe('step');
    expect(steps.filter((s) => s.getAttribute('aria-current')).length).toBe(1);
    cleanup();
    render(<Stepper stages={pipelineFor('BOOKING_FAILED', true)} />);
    expect(screen.getAllByRole('listitem')[5].textContent).toBe('Booking: failed');
  });

  it('card, KPI tile, callout, empty state, timeline and facts render their content', () => {
    render(
      <>
        <Card title="Decision" tag="Rule set v1" id="decision" data-testid="card">
          body
        </Card>
        <KpiTile icon={Inbox} label="Referred to you" value={3} sub="oldest 2 d" />
        <Callout tone="bad" title="Auto-declined." data-testid="callout">
          Sanctions match
        </Callout>
        <EmptyState icon={Inbox} title="No cases in this queue yet" action={<button type="button">Do it</button>} />
        <Timeline label="History" itemTestId="t" items={[{ key: '1', title: 'Submitted', meta: 'Paolo Tan' }, { key: '2', title: 'Referred' }]} />
        <Facts rows={[['Amount', <Money key="m" centavos={15_000_000} />], ['Reference', <Ref key="r">PL-000001</Ref>], ['When', <DateTime key="d" iso="2026-11-28T07:00:00.000Z" />]]} />
      </>,
    );
    expect(screen.getByRole('heading', { name: 'Decision' })).toBeTruthy();
    expect(screen.getByTestId('card').id).toBe('decision');
    expect(screen.getByTestId('kpi-tile').textContent).toBe('Referred to you3oldest 2 d');
    expect(screen.getByTestId('callout').getAttribute('data-tone')).toBe('bad');
    expect(screen.getByText('No cases in this queue yet')).toBeTruthy();
    expect(screen.getAllByTestId('t').map((li) => li.textContent)).toEqual(['SubmittedPaolo Tan', 'Referred']);
    expect(document.body.textContent).toContain('₱150,000.00');
    expect(screen.getByText('PL-000001').className).toContain('font-mono');
    expect(document.querySelector('time')?.getAttribute('dateTime')).toBe('2026-11-28T07:00:00.000Z');
  });
});

describe('buttons and fields', () => {
  it('buttons: variants, disabled, and loading blocks the click', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button variant="danger" size="sm" onClick={onClick}>
        Decline
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Decline' }) as HTMLButtonElement;
    expect(button.className).toContain('bg-red-700');
    expect(button.type).toBe('button');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(
      <Button loading onClick={onClick}>
        Decline
      </Button>,
    );
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<Button>Save</Button>);
    expect(button.className).toContain('bg-ink-800'); // ink is the main button, never gold
  });

  it('a field wraps its control, hint and error, so the error sits next to it', () => {
    render(
      <Field label="Amount (₱)" error="Amount must be between ₱20,000 and ₱500,000." errorTestId="error-amount">
        <MoneyInput aria-invalid placeholder="150,000" />
      </Field>,
    );
    const input = screen.getByLabelText(/^Amount \(₱\)/);
    expect(input.closest('label')?.textContent).toBe('Amount (₱)Amount must be between ₱20,000 and ₱500,000.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.parentElement?.className).toContain("before:content-['₱']");
    cleanup();
    render(
      <Field label="Tenor (months)">
        <Input />
      </Field>,
    );
    expect(screen.getByLabelText('Tenor (months)').tagName).toBe('INPUT');
  });

  it('radio cards keep the native radio and its label', () => {
    const onChange = vi.fn();
    render(<RadioCard name="kind" value="DECLINE" label="Decline" onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Decline'));
    expect(onChange).toHaveBeenCalled();
    expect((screen.getByRole('radio') as HTMLInputElement).checked).toBe(true);
  });
});
