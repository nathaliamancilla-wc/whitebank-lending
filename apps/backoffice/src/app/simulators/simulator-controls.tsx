'use client';

import { useState } from 'react';
import { SIMULATED_SERVICES_LABEL, type SimulatorView } from '@/lib/cases';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

const FAULT_LABEL: Record<SimulatorView['fault'], string> = {
  none: 'Working normally',
  outage: 'Outage (fails at once)',
  timeout: 'Timeout (no answer)',
  malformed: 'Malformed reply',
};

/** One select per simulated provider; each change is sent to the API, which holds the mode. */
export function SimulatorControls({ initial }: { initial: SimulatorView[] }) {
  const [items, setItems] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  async function change(name: string, fault: string) {
    setError(null);
    try {
      const res = await fetch(`/api/simulators/${encodeURIComponent(name)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fault }),
      });
      if (!res.ok) {
        setError(await errorMessageFrom(res));
        return;
      }
      const updated = (await res.json()) as SimulatorView;
      setItems((all) => all.map((s) => (s.name === updated.name ? updated : s)));
    } catch {
      setError(SERVICE_UNAVAILABLE);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Simulator controls</h1>
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="simulated-label">
        {SIMULATED_SERVICES_LABEL}. These switches make the simulated providers fail so the safe handling of decisions, signatures and bookings can be shown. They affect every user until changed back or the API restarts.
      </p>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-3">
        {items.map((s) => (
          <label key={s.name} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium">
            {s.label}
            <select
              value={s.fault}
              onChange={(e) => void change(s.name, e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 font-normal"
              aria-label={`${s.label} mode`}
            >
              {Object.entries(FAULT_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </section>
  );
}
