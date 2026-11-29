import { formatDateTime } from '@/lib/format';
import { formatPesos } from '@/lib/money';

/** Pesos from integer centavos, with tabular figures. */
export function Money({ centavos, className = '' }: { centavos: number; className?: string }) {
  return <span className={`tabular-nums ${className}`}>{formatPesos(centavos)}</span>;
}

/** A loan or case reference in JetBrains Mono. */
export function Ref({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <span className={`font-mono text-[0.92em] ${className}`}>{children}</span>;
}

/** An absolute time in Manila time, as a machine-readable <time>. */
export function DateTime({ iso }: { iso: string }) {
  return <time dateTime={iso}>{formatDateTime(iso)}</time>;
}

/** A definition list of label/value rows. */
export function Facts({ rows, className = '' }: { rows: [React.ReactNode, React.ReactNode][]; className?: string }) {
  return (
    <dl className={`grid grid-cols-1 gap-x-6 gap-y-2 text-[13.5px] sm:grid-cols-[max-content_1fr] ${className}`}>
      {rows.map(([label, value], i) => (
        <div key={i} className="contents">
          <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 sm:pt-0.5">{label}</dt>
          <dd className="font-medium text-ink-800">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
