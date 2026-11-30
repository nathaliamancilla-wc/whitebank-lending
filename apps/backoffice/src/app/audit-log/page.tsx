import { ScrollText } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoadFailed } from '@/components/load-failed';
import { PageHeader } from '@/components/shell/page-header';
import { buttonClass } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, FIELD_CLASS, Input } from '@/components/ui/field';
import { AUDIT_ACTION_OPTIONS, AUDIT_FIELD_FOR, type AuditFilters, type AuditLogPage, auditApiQuery, auditFiltersFrom, auditPageHref } from '@/lib/audit-log';
import { STATUS_LABEL } from '@/lib/cases';
import { DEMO_ACCOUNTS } from '@/lib/demo-accounts';
import { formatDateTime } from '@/lib/format';
import { historyActionLabel } from '@/lib/history-labels';
import { requestIdFrom } from '@/lib/problem';
import { serverApiFetch } from '@/lib/server-api';
import { ROLE_LABEL } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** The API's field errors on a 400, by the page filter they belong to. */
async function filterErrorsFrom(res: Response): Promise<Partial<Record<keyof AuditFilters, string>>> {
  const body = (await res.json().catch(() => ({}))) as { errors?: { field: string; messages: string[] }[] };
  const out: Partial<Record<keyof AuditFilters, string>> = {};
  for (const e of body.errors ?? []) {
    const key = AUDIT_FIELD_FOR[e.field];
    if (key && e.messages[0]) out[key] ??= e.messages[0];
  }
  return out;
}

/**
 * "Audit log" (audit-log spec; add-audit-log-and-alerts D4): every case's
 * activity history, newest first, for the testing account. Filters are a plain
 * GET form, so the page works without client code. A staff role, refused by
 * the API (403), is sent home to its own queue; a mistyped filter (400) keeps
 * the form with its field error; anything else shows the plain failure page.
 */
export default async function AuditLogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = auditFiltersFrom(await searchParams);
  const res = await serverApiFetch(`/audit-log${auditApiQuery(filters)}`);
  if (res.status === 403) return redirect('/');
  let page: AuditLogPage | null = null;
  let errors: Partial<Record<keyof AuditFilters, string>> = {};
  let unmapped: string | null | undefined; // the request ID of a 400 whose errors name no filter on this page
  if (res.status === 400) {
    const requestId = await requestIdFrom(res.clone());
    errors = await filterErrorsFrom(res);
    if (Object.keys(errors).length === 0) unmapped = requestId;
  }
  else if (!res.ok) return <LoadFailed what="The audit log" requestId={await requestIdFrom(res)} />;
  else page = (await res.json()) as AuditLogPage;

  const filtered = Boolean(filters.case || filters.actor || filters.action);
  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        icon={ScrollText}
        title="Audit log"
        description="Every action taken on every case, newest first: who did what, to which case, and when."
        trail={[{ label: 'Testing' }, { label: 'Audit log' }]}
      />
      <Callout tone="info">
        This is the same append-only history each case page shows, across all cases. Sign-ins and simulator switches are not recorded.
      </Callout>

      <Card>
        <form method="get" action="/audit-log" className="grid items-end gap-4 md:grid-cols-[1fr_1fr_1fr_auto]" aria-label="Filter the audit log">
          <Field label="Case" error={errors.case} errorTestId="error-case" errorRole="alert">
            <Input name="case" defaultValue={filters.case} placeholder="PL-000005" aria-invalid={errors.case ? true : undefined} />
          </Field>
          <Field label="User" error={errors.actor} errorRole="alert">
            <select name="actor" defaultValue={filters.actor} className={`h-11 ${FIELD_CLASS}`}>
              <option value="">Anyone</option>
              {/* A value from the address that is not a demo account stays selected, so Apply keeps it. */}
              {filters.actor && !DEMO_ACCOUNTS.some((a) => a.username === filters.actor) && <option value={filters.actor}>{filters.actor}</option>}
              {DEMO_ACCOUNTS.map((a) => (
                <option key={a.username} value={a.username}>
                  {a.displayName} ({ROLE_LABEL[a.role]})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Action" error={errors.action} errorRole="alert">
            <select name="action" defaultValue={filters.action} className={`h-11 ${FIELD_CLASS}`}>
              <option value="">Any action</option>
              {filters.action && !AUDIT_ACTION_OPTIONS.some((o) => o.value === filters.action) && <option value={filters.action}>{filters.action}</option>}
              {AUDIT_ACTION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex gap-2">
            <button type="submit" className={buttonClass('primary')}>
              Apply
            </button>
            {filtered && (
              <Link href="/audit-log" className={buttonClass('secondary')}>
                Clear
              </Link>
            )}
          </div>
        </form>
        {unmapped !== undefined && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-700" data-testid="filter-error">
            These filters could not be applied. Clear them and try again{unmapped ? ` (request ${unmapped})` : ''}.
          </p>
        )}
        {errors.before && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-700">
            {errors.before}
          </p>
        )}
      </Card>

      {page && page.items.length === 0 && (
        <EmptyState icon={ScrollText} title="No entries">
          {filtered ? 'No action matches these filters.' : 'No case has any history yet.'}
        </EmptyState>
      )}

      {page && page.items.length > 0 && (
        <Card flush>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]" data-testid="audit-log">
              <thead className="bg-slate-050 text-[11px] uppercase tracking-[0.07em] text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-bold">When</th>
                  <th className="px-4 py-2.5 font-bold">Who</th>
                  <th className="px-4 py-2.5 font-bold">Case</th>
                  <th className="px-4 py-2.5 font-bold">What happened</th>
                  <th className="px-4 py-2.5 font-bold">Change</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((e) => (
                  <tr key={e.id} className="border-t border-ink-800/6 align-top" data-testid="audit-row">
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-600">
                      <time dateTime={e.occurredAt}>{formatDateTime(e.occurredAt)}</time>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-semibold text-ink-800">{e.actor.displayName}</span>
                      <span className="block text-xs text-slate-500">{ROLE_LABEL[e.actor.role]}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <Link href={`/cases/${e.caseId}`} className="font-mono text-ink-800 underline-offset-2 hover:underline">
                        {e.caseReference}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="text-ink-800">{historyActionLabel(e.action)}</span>
                      <code className="block font-mono text-[10.5px] text-slate-500">{e.action}</code>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {e.fromStatus ? `${STATUS_LABEL[e.fromStatus]} → ` : ''}
                      {STATUS_LABEL[e.toStatus]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {page && (filters.before || page.nextBefore) && (
        <nav aria-label="Audit log pages" className="flex justify-between gap-3">
          {filters.before ? (
            <Link href={auditPageHref({ ...filters, before: '' })} className={buttonClass('secondary', 'sm')}>
              Newest
            </Link>
          ) : (
            <span />
          )}
          {page.nextBefore && (
            <Link href={auditPageHref({ ...filters, before: page.nextBefore })} className={buttonClass('secondary', 'sm')}>
              Older entries
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
