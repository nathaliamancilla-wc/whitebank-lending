/**
 * Time formatting for the console. Absolute times are always in Philippine
 * time (the bank's time zone) so a page renders the same text on every load
 * (A3). Relative "waiting" times are used only in queues.
 */

const DATE_TIME = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
const DATE = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium' });

/** "Nov 28, 2026, 3:00 PM" in Manila time. */
export function formatDateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso));
}

/** "Nov 28, 2026" in Manila time. */
export function formatDate(iso: string): string {
  return DATE.format(new Date(iso));
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long something has waited, coarse: "just now", "12 min", "3 h", "2 d". */
export function formatWaiting(sinceIso: string, nowMs: number): string {
  const elapsed = Math.max(0, nowMs - new Date(sinceIso).getTime());
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h`;
  return `${Math.floor(elapsed / DAY)} d`;
}

/** Up to two initials for an avatar: "Paolo Tan" → "PT". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

/** The server's clock, read once per render of a queue page for its "waiting" times. */
export function serverNow(): number {
  return Date.now();
}
