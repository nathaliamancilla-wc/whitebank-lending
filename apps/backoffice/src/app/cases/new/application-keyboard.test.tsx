import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }) }));

const { ApplicationForm } = await import('./application-form');

const APPLICANTS = [
  { id: '6c1e4f2a-8b3d-4e5f-9a01-2b3c4d5e6f01', fullName: 'Maria Santos', birthDate: '1992-05-14' },
  { id: '7d2f5a3b-9c4e-4f60-8b12-3c4d5e6f7a02', fullName: 'Joel Reyes', birthDate: '1999-03-02' },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('new application by keyboard', () => {
  it('A1: the officer picks an applicant by keyboard', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'case-9', status: 'REFERRED' }), { status: 201, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ApplicationForm applicants={APPLICANTS} />);
    const applicant = screen.getByLabelText(/^Applicant/) as HTMLButtonElement;
    applicant.focus();
    fireEvent.keyDown(applicant, { key: 'ArrowDown' }); // opens on Maria
    fireEvent.keyDown(applicant, { key: 'ArrowDown' }); // moves to Joel
    fireEvent.keyDown(applicant, { key: 'Enter' });
    expect(applicant.value).toBe(APPLICANTS[1].id);
    expect(applicant.textContent).toBe('Joel Reyes (born 1999-03-02)');
    fireEvent.input(screen.getByLabelText('Amount (₱)'), { target: { value: '200,000' } });
    fireEvent.input(screen.getByLabelText('Tenor (months)'), { target: { value: '36' } });
    fireEvent.input(screen.getByLabelText('Declared monthly income (₱)'), { target: { value: '45,000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/cases/case-9'));
    expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toMatchObject({ applicantId: APPLICANTS[1].id, amountCentavos: 20_000_000, tenorMonths: 36 });
  });

  it('U2: submitting without an applicant shows the error inside the applicant field', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<ApplicationForm applicants={APPLICANTS} />);
    fireEvent.click(screen.getByRole('button', { name: 'Submit application' }));
    await waitFor(() => expect(screen.getByLabelText(/^Applicant/).closest('label')?.textContent).toContain('Choose an applicant from the list.'));
    expect(screen.getByLabelText(/^Applicant/).getAttribute('aria-invalid')).toBe('true');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
