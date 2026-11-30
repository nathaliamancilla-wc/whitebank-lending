import type { CaseStatus } from './cases';
import { HISTORY_ACTION_LABEL } from './history-labels';
import type { StaffRole } from './session';

/** One audit-log entry as `GET /audit-log` returns it (audit-log spec). */
export interface AuditEntry {
  id: string;
  caseId: string;
  caseReference: string;
  actor: { id: string; displayName: string; role: StaffRole };
  action: string;
  fromStatus: CaseStatus | null;
  toStatus: CaseStatus;
  occurredAt: string;
  requestId: string;
}

export interface AuditLogPage {
  items: AuditEntry[];
  nextBefore: string | null;
}

/** The page's filters, as they appear in its address (`?case=…&actor=…&action=…&before=…`). */
export interface AuditFilters {
  case: string;
  actor: string;
  action: string;
  before: string;
}

type SearchParams = Record<string, string | string[] | undefined>;

/** The first value of a search parameter (Next 16 gives `string | string[]`), trimmed; '' when absent. */
const first = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim();

export function auditFiltersFrom(params: SearchParams): AuditFilters {
  return { case: first(params.case), actor: first(params.actor), action: first(params.action), before: first(params.before) };
}

/** The API query for the filters, encoded, with empty filters left out (add-audit-log-and-alerts D4). */
export function auditApiQuery(f: AuditFilters): string {
  const q = new URLSearchParams();
  if (f.case) q.set('caseReference', f.case);
  if (f.actor) q.set('actor', f.actor);
  if (f.action) q.set('action', f.action);
  if (f.before) q.set('before', f.before);
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** A link to the audit log page with these filters (used for "Older entries" and "Newest"). */
export function auditPageHref(f: AuditFilters): string {
  const q = new URLSearchParams();
  for (const key of ['case', 'actor', 'action', 'before'] as const) if (f[key]) q.set(key, f[key]);
  const s = q.toString();
  return s ? `/audit-log?${s}` : '/audit-log';
}

/** Which page filter each API field error belongs to. */
export const AUDIT_FIELD_FOR: Record<string, keyof AuditFilters> = { caseReference: 'case', actor: 'actor', action: 'action', before: 'before' };

/** The action filter's options: every recorded action code, by its plain label. */
export const AUDIT_ACTION_OPTIONS: { value: string; label: string }[] = Object.entries(HISTORY_ACTION_LABEL).map(([value, label]) => ({ value, label }));
