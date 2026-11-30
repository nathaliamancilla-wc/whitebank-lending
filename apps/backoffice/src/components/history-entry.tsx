import { Avatar } from '@/components/ui/avatar';
import { type CaseView, STATUS_LABEL } from '@/lib/cases';
import { formatDateTime } from '@/lib/format';
import { historyActionLabel } from '@/lib/history-labels';
import { ROLE_LABEL } from '@/lib/session';

type HistoryEntry = CaseView['history'][number];

/**
 * One activity-history entry as a timeline row (staff-console B6, polish-case-ui
 * D8): the plain-language action first, then who and when, then the status
 * change with the recorded action code as quiet secondary text.
 */
export function historyTimelineItem(h: HistoryEntry, key: string) {
  return {
    key,
    title: historyActionLabel(h.action),
    meta: (
      <span className="mt-0.5 flex items-center gap-1.5">
        <Avatar name={h.actor.displayName} size="xs" />
        <span>
          {h.actor.displayName} ({ROLE_LABEL[h.actor.role]}) · {formatDateTime(h.occurredAt)}
        </span>
      </span>
    ),
    detail: (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span>
          {h.fromStatus ? `${STATUS_LABEL[h.fromStatus]} → ` : ''}
          {STATUS_LABEL[h.toStatus]}
        </span>
        <code className="font-mono text-[10.5px] text-slate-500" data-testid="history-code">
          {h.action}
        </code>
      </span>
    ),
  };
}
