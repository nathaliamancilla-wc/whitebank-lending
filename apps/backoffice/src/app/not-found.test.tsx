import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import NotFound from './not-found';

afterEach(cleanup);

describe('not-found page', () => {
  it('U2: an unknown address shows the not-found page', () => {
    render(<NotFound />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Page not found');
    expect(screen.getByText('The page you asked for does not exist.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to my work' }).getAttribute('href')).toBe('/');
    expect(document.body.textContent).not.toMatch(/stack|Error:|NEXT_/);
  });
});
