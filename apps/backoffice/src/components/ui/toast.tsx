'use client';

import { CircleCheck, CircleX, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

type ToastTone = 'success' | 'error';
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}
interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
}

const NO_OP: ToastApi = { success: () => undefined, error: () => undefined };
const ToastContext = createContext<ToastApi>(NO_OP);

/**
 * Short confirmations after an action (refresh-backoffice-ui design D10).
 * Toasts use role="status", never "alert", so they do not compete with error
 * messages. Outside a provider, useToast is a no-op.
 */
export function useToast(): ToastApi {
  return useContext(ToastContext);
}

let nextId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId++;
      setItems((all) => [...all.slice(-2), { id, tone, message }]);
      setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );
  const api = useMemo<ToastApi>(() => ({ success: (m) => push('success', m), error: (m) => push('error', m) }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed right-4 top-20 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            data-tone={t.tone}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border-l-4 bg-ink-800 px-3.5 py-3 text-[13px] font-semibold text-paper shadow-lift ${
              t.tone === 'success' ? 'border-green-100' : 'border-red-500'
            }`}
          >
            {t.tone === 'success' ? <CircleCheck aria-hidden="true" size={17} className="mt-px shrink-0 text-green-100" /> : <CircleX aria-hidden="true" size={17} className="mt-px shrink-0 text-red-100" />}
            <span className="flex-1">{t.message}</span>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="-mr-1 rounded p-0.5 text-paper/70 hover:text-paper">
              <X aria-hidden="true" size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
