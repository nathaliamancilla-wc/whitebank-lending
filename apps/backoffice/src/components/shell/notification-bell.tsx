'use client';

import { Bell, CircleSlash, ClipboardCheck, ClipboardList, Gavel, Inbox, type LucideIcon, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import type { WaitingKind, WaitingWork } from '@/lib/notifications';

const SHOWN = 5;

/** A grey icon per kind of work (refine-bell-and-filters D2); the sentence carries the meaning. */
const KIND_ICON: Record<WaitingKind, LucideIcon> = {
  recommend: Inbox,
  approve: Gavel,
  'decline-only': CircleSlash,
  prepare: ClipboardList,
  check: ClipboardCheck,
  retry: RotateCcw,
};

/**
 * The top bar's bell (staff-console spec, "The top bar shows the work waiting
 * for the user"; add-audit-log-and-alerts D5): the number of cases waiting for
 * the signed-in user, and up to five of them, each linking to the section of
 * the case where the user acts. Escape or a click outside closes the list and
 * returns focus to the bell. Fresh on every server render (A-84).
 */
export function NotificationBell({ work }: { work: WaitingWork | 'unavailable' }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const count = work === 'unavailable' ? null : work.count;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  const label =
    count === null ? 'Notifications: your waiting work could not be loaded' : `Notifications, ${count} ${count === 1 ? 'case' : 'cases'} waiting for you`;

  // Not `relative`: the panel anchors to the sticky top bar's right edge, so it never runs off a narrow screen.
  return (
    <div>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onBlur={(e) => {
          // Shift+Tab (or Tab) away from the bell while the list is open closes it too.
          const next = e.relatedTarget as Node | null;
          if (open && next && !panel.current?.contains(next)) setOpen(false);
        }}
        onClick={() => setOpen((o) => !o)}
        className="relative grid h-10 w-10 place-items-center rounded-xl text-ink-800 hover:bg-slate-100"
        data-testid="notification-bell"
      >
        <Bell aria-hidden="true" size={19} />
        {count !== null && count > 0 && (
          <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold-500 px-1.5 text-[11px] font-extrabold text-ink-900" data-testid="bell-count">
            {count}
          </span>
        )}
      </button>
      {open && (
        <div
          ref={panel}
          id={panelId}
          onBlur={(e) => {
            // Tabbing out of the list closes it, like Escape and a click outside.
            const next = e.relatedTarget as Node | null;
            if (next && !panel.current?.contains(next) && !button.current?.contains(next)) setOpen(false);
          }}
          role="region" aria-label="Waiting for you" className="absolute right-3 top-full z-40 mt-1 w-96 max-w-[calc(100vw-1.5rem)] rounded-card border border-ink-800/10 bg-paper p-2 shadow-card">
          <p className="px-2 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Waiting for you</p>
          {work === 'unavailable' ? (
            <p className="px-2 pb-2 text-[13px] text-slate-600">Your waiting work could not be loaded.</p>
          ) : work.count === 0 ? (
            <p className="px-2 pb-2 text-[13px] text-slate-600">Nothing is waiting for you.</p>
          ) : (
            <>
              <ul className="flex flex-col">
                {work.items.slice(0, SHOWN).map((i) => {
                  const Icon = KIND_ICON[i.kind];
                  return (
                    <li key={i.caseId}>
                      <Link href={i.href} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-050" data-testid="bell-entry">
                        <span aria-hidden="true" className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
                          <Icon size={16} />
                        </span>
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="text-[13px] leading-snug text-ink-800">{i.text}</span>
                          <span className="font-mono text-[11px] text-slate-500">{i.reference}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <Link href={work.queueHref} onClick={() => setOpen(false)} className="mt-1 block rounded-lg border-t border-ink-800/6 px-2 pb-1 pt-2 text-[13px] font-semibold text-ink-800 hover:underline">
                View all in {work.queueLabel}
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
