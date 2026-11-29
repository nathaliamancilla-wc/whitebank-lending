'use client';

import { Banknote, Building, FlaskConical, Landmark, type LucideIcon, ShieldCheck, Signature } from 'lucide-react';
import { useState } from 'react';
import { Callout } from '@/components/ui/callout';
import { Pill } from '@/components/ui/pill';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { SIMULATED_SERVICES_LABEL, type SimulatorView } from '@/lib/cases';
import { errorMessageFrom, SERVICE_UNAVAILABLE } from '@/lib/problem';

const FAULT_OPTIONS: { value: SimulatorView['fault']; label: string; description: string }[] = [
  { value: 'none', label: 'Working normally', description: 'Answers as the seeded data says' },
  { value: 'outage', label: 'Outage (fails at once)', description: 'Refuses every call' },
  { value: 'timeout', label: 'Timeout (no answer)', description: 'Never answers in time' },
  { value: 'malformed', label: 'Malformed reply', description: 'Answers with an unusable reply' },
];

const PROVIDER_ICON: Record<string, LucideIcon> = {
  bureau: Building,
  'kyc-aml': ShieldCheck,
  core: Landmark,
  'e-signature': Signature,
  disbursement: Banknote,
};

/** One card per simulated provider; each change is sent to the API, which holds the mode. */
export function SimulatorControls({ initial }: { initial: SimulatorView[] }) {
  const toast = useToast();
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
      toast.success(`${updated.label}: ${FAULT_OPTIONS.find((o) => o.value === updated.fault)?.label ?? updated.fault}.`);
    } catch {
      setError(SERVICE_UNAVAILABLE);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div data-testid="simulated-label">
        <Callout tone="warn" icon={FlaskConical} title={`${SIMULATED_SERVICES_LABEL}.`}>
          These switches make the simulated providers fail so the safe handling of decisions, signatures and bookings can be shown. They affect every user until changed back or the API restarts.
        </Callout>
      </div>
      {error && (
        <p role="alert" className="rounded-field border border-red-100 bg-red-050 px-3 py-2 text-[13px] font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {items.map((s) => {
          const Icon = PROVIDER_ICON[s.name] ?? FlaskConical;
          const failing = s.fault !== 'none';
          return (
            <div key={s.name} className={`flex flex-col gap-3 rounded-card border bg-paper px-5 py-4 shadow-card ${failing ? 'border-red-100' : 'border-ink-800/10'}`}>
              <div className="flex items-center gap-3">
                <span className={`grid h-10 w-10 place-items-center rounded-xl ${failing ? 'bg-red-050 text-red-700' : 'bg-lav text-ink-800'}`}>
                  <Icon aria-hidden="true" size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] font-bold text-ink-800">{s.label}</h2>
                  <p className="font-mono text-xs text-slate-500">{s.name}</p>
                </div>
                {failing ? <Pill tone="bad">Failing on purpose</Pill> : <Pill tone="ok">Normal</Pill>}
              </div>
              <Select aria-label={`${s.label} mode`} value={s.fault} options={FAULT_OPTIONS} onChange={(fault) => void change(s.name, fault)} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
