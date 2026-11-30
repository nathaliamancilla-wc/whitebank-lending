import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { WaitingWork } from '@/lib/notifications';
import { NotificationBell } from './notification-bell';

afterEach(cleanup);

const work = (n: number): WaitingWork => ({
  count: n,
  items: Array.from({ length: n }, (_, k) => ({ caseId: `c${k}`, reference: `PL-00000${k}`, applicantName: 'Maria Santos', text: 'Approve or decline', href: `/cases/c${k}#referral` })),
  queueHref: '/queues/approvals',
  queueLabel: 'Approvals',
});

describe('notification bell', () => {
  it('R1: the bell links to the full queue and closes with Escape', () => {
    render(<NotificationBell work={work(7)} />);
    const bell = screen.getByRole('button', { name: 'Notifications, 7 cases waiting for you' });
    expect(screen.getByTestId('bell-count').textContent).toBe('7');
    expect(bell.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(bell);
    expect(bell.getAttribute('aria-expanded')).toBe('true');
    const panel = screen.getByRole('region', { name: 'Waiting for you' });
    const links = within(panel).getAllByRole('link');
    expect(links).toHaveLength(6); // five cases and "View all"
    expect(links[0].getAttribute('href')).toBe('/cases/c0#referral');
    expect(links[0].textContent).toContain('PL-000000 · Maria Santos');
    expect(links[5].textContent).toBe('View all in Approvals');
    expect(links[5].getAttribute('href')).toBe('/queues/approvals');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
    expect(document.activeElement).toBe(bell);
  });

  it('the bell controls the list only while it is open, and tabbing out closes it', () => {
    render(
      <>
        <NotificationBell work={work(2)} />
        <button type="button">elsewhere</button>
      </>,
    );
    const bell = screen.getByRole('button', { name: 'Notifications, 2 cases waiting for you' });
    expect(bell.getAttribute('aria-controls')).toBeNull();
    fireEvent.click(bell);
    const panel = screen.getByRole('region', { name: 'Waiting for you' });
    expect(bell.getAttribute('aria-controls')).toBe(panel.id);
    fireEvent.blur(within(panel).getAllByRole('link')[0], { relatedTarget: screen.getByRole('button', { name: 'elsewhere' }) });
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
    // Shift+Tab from the bell itself closes it as well.
    fireEvent.click(bell);
    fireEvent.blur(bell, { relatedTarget: screen.getByRole('button', { name: 'elsewhere' }) });
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
  });

  it('a click outside closes the list; nothing waiting shows no number', () => {
    render(
      <>
        <NotificationBell work={work(0)} />
        <p>outside</p>
      </>,
    );
    expect(screen.queryByTestId('bell-count')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications, 0 cases waiting for you' }));
    expect(screen.getByRole('region', { name: 'Waiting for you' }).textContent).toContain('Nothing is waiting for you.');
    fireEvent.mouseDown(screen.getByText('outside'));
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
  });

  it('U2: the bell is quiet when the queue cannot be read', () => {
    render(<NotificationBell work="unavailable" />);
    expect(screen.queryByTestId('bell-count')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Notifications: your waiting work could not be loaded' }));
    expect(screen.getByRole('region', { name: 'Waiting for you' }).textContent).toContain('Your waiting work could not be loaded.');
  });
});
