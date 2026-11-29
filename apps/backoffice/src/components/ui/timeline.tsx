/** A vertical activity timeline: a dot per entry, joined by a line. */
export function Timeline({
  items,
  label,
  itemTestId,
}: {
  items: { key: string; title: React.ReactNode; meta?: React.ReactNode; detail?: React.ReactNode }[];
  label: string;
  itemTestId?: string;
}) {
  return (
    <ol aria-label={label} className="flex flex-col">
      {items.map((item, i) => (
        <li key={item.key} className="relative pb-4 pl-6 last:pb-0" data-testid={itemTestId}>
          {i < items.length - 1 && <span aria-hidden="true" className="absolute left-[5px] top-3 h-full w-px bg-ink-800/12" />}
          <span aria-hidden="true" className={`absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-paper ${i === items.length - 1 ? 'bg-gold-500' : 'bg-ink-700'} ring-1 ring-ink-800/15`} />
          <div className="text-[13px] font-semibold text-ink-800">{item.title}</div>
          {item.meta && <div className="text-xs text-slate-500">{item.meta}</div>}
          {item.detail && <div className="mt-0.5 text-xs text-slate-500">{item.detail}</div>}
        </li>
      ))}
    </ol>
  );
}
