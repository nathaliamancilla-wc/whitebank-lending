/** One figure tile: a label, its value and an optional line under it. */
export interface StatItem {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
}

/**
 * A row of figure tiles (polish-case-ui D4, U4). Headline tiles (`lg`) put the
 * label at the top and the value at the bottom, so values line up even when a
 * label wraps; fact tiles (`sm`, one-line labels) start every value on the same
 * line, so a two-line date does not push its neighbours down. A text value
 * (money, months) never breaks across lines. Two columns
 * until the page is wide enough for four.
 */
export function StatGrid({
  items,
  label,
  size = 'lg',
  'data-testid': testId,
}: {
  items: StatItem[];
  label?: string;
  /** `lg`: headline figures (money); `sm`: facts such as dates and versions. */
  size?: 'lg' | 'sm';
  'data-testid'?: string;
}) {
  return (
    <dl aria-label={label} className={`grid grid-cols-2 gap-3 ${items.length === 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`} data-testid={testId}>
      {items.map((item) => (
        <div key={item.label} className={`flex min-w-0 flex-col gap-1 rounded-field ${size === 'lg' ? 'justify-between' : 'justify-start'} border border-ink-800/8 bg-slate-050 px-3 py-2.5`} data-testid="stat-tile">
          <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">{item.label}</dt>
          <dd className={`${size === 'lg' ? 'font-display text-[17px] font-extrabold' : 'text-[13.5px] font-semibold'} leading-tight text-ink-800 tabular-nums ${typeof item.value === 'string' ? 'whitespace-nowrap' : ''}`}>
            {item.value}
            {item.sub && <span className="mt-0.5 block font-sans text-xs font-medium text-slate-500">{item.sub}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
