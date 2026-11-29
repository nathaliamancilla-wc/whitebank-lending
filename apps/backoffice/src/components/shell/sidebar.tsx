import Link from 'next/link';
import type { StaffRole } from '@/lib/session';
import { currentHref, NAV } from './nav-config';

/**
 * The dark ink sidebar: brand, the role's menu groups with icons, and the
 * queue count on the role's own queue. Purely presentational; the current
 * path and the count come from the shell.
 */
export function Sidebar({
  user,
  currentPath,
  queueCount = null,
  onNavigate,
}: {
  user: { role: StaffRole };
  currentPath: string;
  queueCount?: number | null;
  onNavigate?: () => void;
}) {
  const current = currentHref(user.role, currentPath);
  return (
    <div className="bg-sidebar flex h-full flex-col text-paper">
      <Link href="/" onClick={onNavigate} className="flex items-center gap-3 px-5 pb-4 pt-5" aria-label="WhiteBank Lending, my work">
        <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-xl bg-gold-500 text-ink-900">
          <svg viewBox="0 0 24 16" width="20" height="14" fill="currentColor">
            <path d="M0 0h4.2l2.6 10.2L9.6 0h4.8l2.8 10.2L19.8 0H24l-4.6 16h-4.4L12 5.6 9 16H4.6z" />
          </svg>
        </span>
        <span className="flex flex-col leading-tight">
          <span className="font-display text-[17px] font-extrabold tracking-tight text-paper">WhiteBank</span>
          <span className="text-xs text-paper/60">Lending console</span>
        </span>
      </Link>

      <nav aria-label="Main menu" className="flex-1 overflow-y-auto px-3 pb-4">
        {NAV[user.role].map((group) => (
          <div key={group.label} className="mt-4">
            <p className="mb-1.5 px-3 text-[10.5px] font-bold uppercase tracking-[0.1em] text-paper/50">{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const active = current === item.href;
                const Icon = item.icon;
                const counted = item.queue !== undefined && queueCount !== null;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      aria-label={counted ? `${item.label}, ${queueCount} ${queueCount === 1 ? 'case' : 'cases'}` : undefined}
                      className={`relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] ${
                        active ? 'bg-paper/12 font-semibold text-paper' : 'font-medium text-paper/85 hover:bg-paper/6 hover:text-paper'
                      }`}
                    >
                      {active && <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-gold-500" />}
                      <Icon aria-hidden="true" size={17} strokeWidth={2} className={active ? 'text-gold-500' : 'text-paper/70'} />
                      <span className="flex-1">{item.label}</span>
                      {counted && (
                        <span
                          aria-hidden="true"
                          className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-extrabold ${queueCount > 0 ? 'bg-gold-500 text-ink-900' : 'bg-paper/12 text-paper/60'}`}
                          data-testid="queue-count"
                        >
                          {queueCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <p className="border-t border-paper/10 px-5 py-4 text-[11px] leading-snug text-paper/45">
        Synthetic data only. External services are simulated.
      </p>
    </div>
  );
}
