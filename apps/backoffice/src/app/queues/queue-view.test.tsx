import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { QueueView } from './queue-view';

describe('queue page', () => {
  afterEach(cleanup);

  it('R1: empty queue shows a clear message', () => {
    for (const queue of ['referrals', 'approvals', 'bookings'] as const) {
      render(<QueueView queue={queue} items={[]} count={0} />);
      expect(screen.getByText('No cases in this queue yet')).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
      cleanup();
    }
  });

  it("D4: console referrals queue shows the case with its reasons", () => {
    render(
      <QueueView
        queue="referrals"
        count={1}
        items={[
          {
            id: 'c-joel',
            reference: 'PL-000002',
            applicantName: 'Joel Reyes',
            amountCentavos: 20_000_000,
            tenorMonths: 36,
            reasons: [
              { code: 'SCORE_GREY_ZONE', label: 'Credit score is in the 600 to 699 review band' },
              { code: 'THIN_FILE', label: 'Thin bureau file: too little credit history to score confidently' },
            ],
            decidedAt: '2026-11-28T07:00:01.000Z',
          },
        ]}
      />,
    );
    const rows = screen.getAllByTestId('queue-row');
    expect(rows).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'PL-000002' }).getAttribute('href')).toBe('/cases/c-joel');
    expect(rows[0].textContent).toContain('Joel Reyes');
    expect(rows[0].textContent).toContain('₱200,000.00');
    expect(rows[0].textContent).toContain('Credit score is in the 600 to 699 review band');
    expect(rows[0].textContent).toContain('Thin bureau file: too little credit history to score confidently');
    expect(screen.queryByText('No cases in this queue yet')).toBeNull();
  });
});
