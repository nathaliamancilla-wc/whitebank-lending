import { dueDates } from './due-dates';

describe('dueDates', () => {
  it('B3: due dates fall monthly on the booking day, clamped to month end', () => {
    expect(dueDates('2027-01-31', 6)).toEqual(['2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30', '2027-07-31']);
    expect(dueDates('2028-01-31', 2)).toEqual(['2028-02-29', '2028-03-31']); // leap year
    expect(dueDates('2026-11-15', 3)).toEqual(['2026-12-15', '2027-01-15', '2027-02-15']); // crosses the year
    expect(dueDates('2026-11-28', 36)).toHaveLength(36);
    expect(dueDates('2026-11-28', 36)[35]).toBe('2029-11-28');
  });

  it('refuses a malformed booking date', () => {
    expect(() => dueDates('28/11/2026', 6)).toThrow();
  });
});
