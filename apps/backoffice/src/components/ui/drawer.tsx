'use client';

import { useEffect, useRef } from 'react';

/**
 * A side panel that is always in place on wide screens and slides in over the
 * page below the `lg` breakpoint (the mobile sidebar). It is one element at
 * every width, so nothing in it is ever rendered twice. Escape and a click on
 * the scrim close it.
 */
export function Drawer({ open, onClose, label, children, className = '' }: { open: boolean; onClose: () => void; label: string; children: React.ReactNode; className?: string }) {
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      <div aria-hidden="true" onClick={onClose} className={`fixed inset-0 z-40 bg-ink-900/40 lg:hidden ${open ? 'block' : 'hidden'}`} />
      <aside
        ref={panelRef}
        aria-label={label}
        data-open={open}
        className={`fixed inset-y-0 left-0 z-50 w-[264px] transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        } ${className}`}
      >
        {children}
      </aside>
    </>
  );
}
