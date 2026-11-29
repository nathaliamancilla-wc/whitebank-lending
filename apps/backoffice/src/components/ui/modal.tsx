'use client';

import { useEffect, useId, useRef } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal dialog: Escape and a click on the scrim cancel, focus stays inside
 * (Tab and Shift+Tab wrap), and it starts on `initialFocus` (or the first
 * control). The caller decides what cancelling means.
 */
export function Modal({
  title,
  children,
  footer,
  onCancel,
  initialFocus,
}: {
  title: string;
  children?: React.ReactNode;
  footer: React.ReactNode;
  onCancel: () => void;
  initialFocus?: React.RefObject<HTMLElement | null>;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  // The latest onCancel, so the effect below runs once and never steals focus on a re-render.
  const cancelRef = useRef(onCancel);
  useEffect(() => {
    cancelRef.current = onCancel;
  });

  useEffect(() => {
    (initialFocus?.current ?? dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [initialFocus]);

  function trapTab(e: React.KeyboardEvent) {
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const items = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/45 px-4"
      data-testid="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={trapTab}
        className="flex max-h-[90vh] w-full max-w-[520px] flex-col overflow-y-auto rounded-card bg-paper shadow-lift"
      >
        <div className="px-6 pb-2 pt-5">
          <h2 id={titleId} className="font-display text-lg font-extrabold text-ink-800">
            {title}
          </h2>
        </div>
        {children && <div className="px-6 pb-2 text-[13.5px] text-slate-600">{children}</div>}
        <div className="mt-3 flex justify-end gap-2 border-t border-ink-800/6 px-6 py-4">{footer}</div>
      </div>
    </div>
  );
}
