/** `YYYY-MM-DD` of an instant in Philippine time, the bank's time zone (A-31, A-43). */
export function manilaDate(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}
