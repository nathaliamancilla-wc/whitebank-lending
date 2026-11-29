'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  /** Makes the column sortable by this value. */
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'right';
  className?: string;
}

export interface FilterChip<T> {
  key: string;
  label: string;
  test: (row: T) => boolean;
}

/**
 * A dense, sortable table with filter chips and a text filter (refresh-
 * backoffice-ui design D8). Rows open by click or Enter by following the row's
 * first link, so every row stays a plain link for keyboards and tests; no
 * router is needed. Data comes from the server page as plain props.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowTestId,
  caption,
  chips,
  search,
  empty,
  noMatches = 'No cases match these filters.',
  loading,
  initialSort,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  rowTestId?: string;
  caption: string;
  chips?: FilterChip<T>[];
  search?: { placeholder: string; text: (row: T) => string };
  empty: React.ReactNode;
  noMatches?: string;
  loading?: boolean;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
}) {
  const [chip, setChip] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(initialSort ?? null);

  const shown = useMemo(() => {
    let out = rows;
    const active = chips?.find((c) => c.key === chip);
    if (active) out = out.filter(active.test);
    const q = query.trim().toLowerCase();
    if (search && q) out = out.filter((r) => search.text(r).toLowerCase().includes(q));
    const col = sort && columns.find((c) => c.key === sort.key);
    if (sort && col?.sortValue) {
      const value = col.sortValue;
      out = [...out].sort((a, b) => {
        const x = value(a);
        const y = value(b);
        const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        return sort.dir === 'asc' ? cmp : -cmp;
      });
    }
    return out;
  }, [rows, chips, chip, query, search, sort, columns]);

  if (loading) return <TableSkeleton columns={columns.length} />;
  if (rows.length === 0) return <>{empty}</>;

  function toggleSort(key: string) {
    setSort((s) => (s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  }

  function openRow(e: React.MouseEvent<HTMLTableRowElement> | React.KeyboardEvent<HTMLTableRowElement>) {
    const target = e.target as HTMLElement;
    if (target.closest('a, button, input, label')) return; // the control handles itself
    if ('key' in e && e.key !== 'Enter') return;
    e.currentTarget.querySelector<HTMLAnchorElement>('a[href]')?.click();
  }

  return (
    <div>
      {(chips || search) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-800/6 px-4 py-3">
          {chips && (
            <div role="group" aria-label="Filter" className="flex flex-wrap gap-1.5">
              {[{ key: '__all', label: 'All', test: () => true } as FilterChip<T>, ...chips].map((c) => {
                const pressed = c.key === '__all' ? chip === null : chip === c.key;
                const count = rows.filter(c.test).length;
                return (
                  <button
                    key={c.key}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setChip(c.key === '__all' ? null : c.key)}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ring-1 ring-inset ${
                      pressed ? 'bg-ink-800 text-paper ring-ink-800' : 'bg-paper text-ink-700 ring-ink-800/15 hover:bg-slate-050'
                    }`}
                  >
                    {c.label}
                    <span className={`rounded-full px-1.5 font-mono text-[10.5px] ${pressed ? 'bg-paper/15' : 'bg-slate-100 text-slate-500'}`}>{count}</span>
                  </button>
                );
              })}
            </div>
          )}
          {search && (
            <label className="relative ml-auto w-full sm:w-64">
              <span className="sr-only">{search.placeholder}</span>
              <Search aria-hidden="true" size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={search.placeholder}
                className="h-8 w-full rounded-full border-[1.5px] border-slate-200 bg-slate-050 pl-8 pr-3 text-xs text-ink-800 placeholder:text-slate-400 focus-visible:border-gold-500"
              />
            </label>
          )}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => {
                const sorted = sort?.key === c.key ? sort.dir : null;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : c.sortValue ? 'none' : undefined}
                    className={`whitespace-nowrap border-b border-ink-800/10 bg-slate-050 px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.07em] text-slate-500 ${c.align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    {c.sortValue ? (
                      <button type="button" onClick={() => toggleSort(c.key)} className={`inline-flex items-center gap-1 uppercase hover:text-ink-800 ${c.align === 'right' ? 'flex-row-reverse' : ''}`}>
                        {c.header}
                        {sorted === 'asc' ? <ArrowUp aria-hidden="true" size={12} /> : sorted === 'desc' ? <ArrowDown aria-hidden="true" size={12} /> : <ArrowUpDown aria-hidden="true" size={12} className="opacity-50" />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-500">
                  {noMatches}
                </td>
              </tr>
            ) : (
              shown.map((row) => (
                <tr
                  key={rowKey(row)}
                  data-testid={rowTestId}
                  onClick={openRow}
                  onKeyDown={openRow}
                  className="group cursor-pointer border-b border-ink-800/6 last:border-0 hover:bg-slate-050"
                >
                  {columns.map((c) => (
                    <td key={c.key} className={`px-4 py-3 align-middle ${c.align === 'right' ? 'text-right' : ''} ${c.className ?? ''}`}>
                      {c.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Placeholder rows while a table loads. */
export function TableSkeleton({ columns = 5, rows = 4 }: { columns?: number; rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-3 p-4" data-testid="table-skeleton">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-4">
          {Array.from({ length: columns }, (_, c) => (
            <span key={c} className="h-4 flex-1 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ))}
    </div>
  );
}
