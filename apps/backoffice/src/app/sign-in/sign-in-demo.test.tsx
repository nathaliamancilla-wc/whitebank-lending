import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }) }));

const { SignInView } = await import('./sign-in-view');

afterEach(cleanup);

describe('sign-in demo accounts', () => {
  // Requirement changed by polish-case-ui (A-81): the demo password, already shown in this dialog, is filled in too.
  it('R1: choosing a demo account fills in its username and the demo password', () => {
    render(<SignInView health={{ reachable: true, status: 'ok' }} demoPassword="demo-pass-123" expired={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Demo accounts' }));
    const section = screen.getByRole('heading', { name: 'Demo only · synthetic data' }).closest('section') as HTMLElement;
    fireEvent.click(within(section).getByRole('button', { name: /rina\.aquino/ }));
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('rina.aquino');
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('demo-pass-123');
    expect(screen.queryByRole('dialog')).toBeNull(); // choosing an account closes the dialog
  });

  it('R1: without a configured demo password only the username is filled', () => {
    render(<SignInView health={{ reachable: true, status: 'ok' }} demoPassword={undefined} expired={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Demo accounts' }));
    const section = screen.getByRole('heading', { name: 'Demo only · synthetic data' }).closest('section') as HTMLElement;
    expect(section.textContent).toContain('DEMO_PASSWORD is not set');
    fireEvent.click(within(section).getByRole('button', { name: /paolo\.tan/ }));
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('paolo.tan');
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
  });

  it('P1: demo accounts cannot be chosen while the API is unreachable', () => {
    render(<SignInView health={{ reachable: false, reason: 'API is not reachable' }} demoPassword="x" expired={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Demo accounts' }));
    const section = screen.getByRole('heading', { name: 'Demo only · synthetic data' }).closest('section') as HTMLElement;
    for (const b of within(section).getAllByRole('button')) expect((b as HTMLButtonElement).disabled).toBe(true);
  });
});
