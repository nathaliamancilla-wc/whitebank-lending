const pad = (n: number, width: number) => String(n).padStart(width, '0');

/**
 * Due dates of `n` monthly installments (docs/domain.md §8, A-43): installment
 * k falls due k months after the booking date, on the same day of the month,
 * clamped to that month's last day. Calendar arithmetic in UTC on plain
 * `YYYY-MM-DD` dates, so no time zone can shift a day. No business-day
 * adjustment (A-11).
 */
export function dueDates(bookingDate: string, n: number): string[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bookingDate);
  if (!m) throw new Error('The booking date must be YYYY-MM-DD.');
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return Array.from({ length: n }, (_, i) => {
    const monthIndex = month - 1 + i + 1; // 0-based month of installment i + 1
    const y = year + Math.floor(monthIndex / 12);
    const mo = monthIndex % 12;
    const lastDay = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    return `${pad(y, 4)}-${pad(mo + 1, 2)}-${pad(Math.min(day, lastDay), 2)}`;
  });
}
