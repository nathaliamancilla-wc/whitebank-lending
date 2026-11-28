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
});
