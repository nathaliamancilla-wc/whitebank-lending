/**
 * A white card on the cloud page (radius 16px, soft ink-tinted shadow). With a
 * title it gets a header row: title, an optional tag, and optional actions.
 */
export function Card({
  title,
  titleLevel = 2,
  tag,
  actions,
  children,
  id,
  flush,
  className = '',
  'data-testid': testId,
}: {
  title?: React.ReactNode;
  titleLevel?: 2 | 3;
  tag?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
  /** No body padding, for tables that run edge to edge. */
  flush?: boolean;
  className?: string;
  'data-testid'?: string;
}) {
  const Heading = titleLevel === 2 ? 'h2' : 'h3';
  return (
    <div id={id} data-testid={testId} className={`min-w-0 scroll-mt-20 rounded-card border border-ink-800/10 bg-paper shadow-card ${className}`}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-ink-800/6 px-5 py-3.5">
          <div className="flex min-w-0 items-baseline gap-2">
            <Heading className="text-[15px] font-bold text-ink-800">{title}</Heading>
            {tag && <span className="text-xs text-slate-500">{tag}</span>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={flush ? '' : 'px-5 py-4'}>{children}</div>
    </div>
  );
}
