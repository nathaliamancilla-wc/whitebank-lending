'use client';

import { Lightbulb, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GETTING_STARTED, GETTING_STARTED_STORAGE_KEY } from '@/lib/getting-started';
import type { StaffRole } from '@/lib/session';

function readDismissed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false; // storage refused: show the card
  }
}

/**
 * First-use help on each role's home queue (staff-console spec). Dismissing it
 * is remembered in this browser; when the browser keeps no storage, it is
 * remembered for the visit only and nothing breaks.
 */
export function GettingStarted({ role }: { role: StaffRole }) {
  const key = GETTING_STARTED_STORAGE_KEY(role);
  // Shown on the server render and first paint; hidden after mount if dismissed earlier.
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage after hydration
    if (readDismissed(key)) setDismissed(true);
  }, [key]);

  if (dismissed) return null;
  const copy = GETTING_STARTED[role];

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(key, '1');
    } catch {
      // storage refused: dismissed for this visit only
    }
  }

  return (
    <section aria-label="Getting started" className="mb-6 rounded-card border border-ink-800/8 bg-lav px-5 py-4" data-testid="getting-started">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-paper text-gold-600">
          <Lightbulb size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold text-ink-800">{copy.title}</h2>
          <p className="mt-0.5 text-[13px] text-slate-600">{copy.intro}</p>
          <ol className="mt-2 grid gap-1.5 text-[13px] text-ink-700 md:grid-cols-3 md:gap-4">
            {copy.steps.map((step, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink-800 text-[11px] font-bold text-paper">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
        <button type="button" onClick={dismiss} aria-label="Dismiss getting started" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-paper hover:text-ink-800">
          <X aria-hidden="true" size={16} />
        </button>
      </div>
    </section>
  );
}
