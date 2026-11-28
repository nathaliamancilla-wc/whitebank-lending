/** A work queue page. Items are added by later slices (applications, decisions, bookings). */
export interface QueueResponse {
  items: never[];
  count: number;
}
