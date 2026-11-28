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

  it('X2: console shows the exception queue', () => {
    const row = (id: string, reference: string, status: string, stage: string) => ({
      id,
      reference,
      status,
      stage,
      applicantName: 'Maria Santos',
      amountCentavos: 15_000_000,
      tenorMonths: 24,
      preparedBy: stage === 'AWAITING_CHECK' ? { id: 'u-marco', displayName: 'Marco Bautista' } : null,
      updatedAt: '2026-11-28T08:00:00.000Z',
    });
    render(
      <QueueView
        queue="bookings"
        count={3}
        items={[
          row('c-failed', 'PL-000009', 'BOOKING_FAILED', 'EXCEPTION'),
          row('c-signed', 'PL-000007', 'SIGNED', 'READY_TO_PREPARE'),
          row('c-pending', 'PL-000008', 'PENDING_BOOKING_CHECK', 'AWAITING_CHECK'),
        ] as never}
      />,
    );
    const sections = ['Ready to prepare', 'Awaiting check', 'Exceptions'].map((name) => screen.getByRole('region', { name }));
    expect(sections[0].textContent).toContain('PL-000007');
    expect(sections[1].textContent).toContain('Prepared by Marco Bautista');
    expect(sections[2].textContent).toContain('PL-000009');
    expect(sections[2].textContent).toContain('Booking failed');
    const link = sections[2].querySelector('a');
    expect(link?.getAttribute('href')).toBe('/cases/c-failed');
  });

  it("V4: console flags cases above the approver's authority", () => {
    render(
      <QueueView
        queue="approvals"
        count={1}
        items={[
          {
            id: 'c-maria',
            reference: 'PL-000003',
            applicantName: 'Maria Santos',
            requested: { amountCentavos: 40_000_000, tenorMonths: 24 },
            recommendation: {
              kind: 'APPROVE_AS_REQUESTED',
              amountCentavos: 40_000_000,
              tenorMonths: 24,
              overrideReason: null,
              recommendedBy: { id: 'u-paolo', displayName: 'Paolo Tan' },
              recommendedAt: '2026-11-28T07:05:00.000Z',
            },
            score: 726,
            grade: 'B',
            approvable: false,
            notApprovableReason: 'ABOVE_AUTHORITY',
          },
        ]}
      />,
    );
    const row = screen.getByTestId('queue-row');
    expect(screen.getByRole('link', { name: 'PL-000003' }).getAttribute('href')).toBe('/cases/c-maria');
    for (const text of ['Maria Santos', '₱400,000.00, 24 months', 'Approve as requested: ₱400,000.00 for 24 months', 'recommended by Paolo Tan', 'Above your approval authority']) {
      expect(row.textContent).toContain(text);
    }
  });
});
