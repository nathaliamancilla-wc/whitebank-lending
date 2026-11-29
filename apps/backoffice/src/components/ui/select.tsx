'use client';

import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { FIELD_CLASS } from './field';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

/** Above this many options, the list gets a search box. */
const SEARCH_THRESHOLD = 7;

/**
 * A styled, keyboard-usable choice list (refresh-backoffice-ui design D4): the
 * WAI-ARIA "select-only combobox". The trigger is a button with
 * role="combobox" whose `value` is the current value, so it can be read like a
 * native select; the popup is a listbox of options.
 *
 * Keys: Enter, Space, Alt+Down or the arrows open it; arrows, Home and End
 * move; Enter or Space chooses; Escape or Tab closes without changing; typed
 * letters jump to the next option starting with them.
 *
 * It may sit inside a <label>: option clicks cancel their default action, so
 * the label never re-opens the list.
 */
export function Select({
  value,
  onChange,
  options,
  placeholder = 'Choose…',
  'aria-label': ariaLabel,
  labelledBy,
  name,
  id,
  disabled,
  invalid,
  describedBy,
  onBlur,
  className = '',
  ref,
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  'aria-label'?: string;
  /** Id of the visible label text; the trigger is then announced as "label, current value". */
  labelledBy?: string;
  name?: string;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  onBlur?: () => void;
  className?: string;
  ref?: React.Ref<HTMLButtonElement>;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const valueId = `${uid}-value`;
  const optionId = (i: number) => `${uid}-opt-${i}`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: '', at: 0 });

  const searchable = options.length > SEARCH_THRESHOLD;
  const visible = useMemo(
    () => (searchable && query ? options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase())) : options),
    [options, query, searchable],
  );
  const selected = options.find((o) => o.value === value);
  // The active option, kept inside the (possibly filtered) list.
  const current = Math.min(active, Math.max(0, visible.length - 1));

  function openList(start?: number) {
    if (disabled) return;
    const i = start ?? Math.max(0, options.findIndex((o) => o.value === value));
    setQuery('');
    setActive(i);
    setOpen(true);
  }

  function close(refocus = true) {
    setOpen(false);
    setQuery('');
    if (refocus) triggerRef.current?.focus();
  }

  function choose(option: SelectOption | undefined) {
    if (!option) return;
    if (option.value !== value) onChange(option.value);
    close();
  }

  /** The next option (after the active one, wrapping) whose label starts with what was typed. */
  function matchTyped(key: string, from: number, now: number): number {
    typed.current = { text: now - typed.current.at < 700 ? typed.current.text + key.toLowerCase() : key.toLowerCase(), at: now };
    const text = typed.current.text;
    const list = visible;
    for (let step = text.length > 1 ? 0 : 1; step <= list.length; step++) {
      const i = (from + step) % list.length;
      if (list[i]?.label.toLowerCase().startsWith(text)) return i;
    }
    return -1;
  }

  function onTriggerKey(e: React.KeyboardEvent) {
    if (open) return onListKey(e);
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      const current = Math.max(0, options.findIndex((o) => o.value === value));
      openList(e.key === 'ArrowUp' && !selected ? options.length - 1 : current);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      openList(e.key === 'Home' ? 0 : options.length - 1);
    } else if (e.key.length === 1 && /\S/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const i = matchTyped(e.key, Math.max(0, options.findIndex((o) => o.value === value)), e.timeStamp);
      if (i >= 0) openList(i);
    }
  }

  function onListKey(e: React.KeyboardEvent) {
    const last = visible.length - 1;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive(Math.min(last, current + 1));
        return;
      case 'ArrowUp':
        e.preventDefault();
        if (e.altKey) return choose(visible[current]);
        setActive(Math.max(0, current - 1));
        return;
      case 'Home':
        e.preventDefault();
        setActive(0);
        return;
      case 'End':
        e.preventDefault();
        setActive(last);
        return;
      case 'PageDown':
        e.preventDefault();
        setActive(Math.min(last, current + 10));
        return;
      case 'PageUp':
        e.preventDefault();
        setActive(Math.max(0, current - 10));
        return;
      case 'Enter':
        e.preventDefault();
        return choose(visible[current]);
      case ' ':
        if (e.target === searchRef.current) return; // a space is part of the search text
        e.preventDefault();
        return choose(visible[current]);
      case 'Escape':
        e.preventDefault();
        e.stopPropagation(); // never also close a dialog around it
        return close();
      case 'Tab':
        return close(false);
      default:
        if (e.target !== searchRef.current && e.key.length === 1 && /\S/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
          const i = matchTyped(e.key, current, e.timeStamp);
          if (i >= 0) setActive(i);
        }
    }
  }

  // Close on a press outside; keep the active option in view; focus the search box when there is one.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  useEffect(() => {
    if (open && searchable) searchRef.current?.focus();
  }, [open, searchable]);
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${current}"]`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [open, current]);

  const setTriggerRef = (el: HTMLButtonElement | null) => {
    triggerRef.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) (ref as React.MutableRefObject<HTMLButtonElement | null>).current = el;
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={setTriggerRef}
        id={id}
        type="button"
        role="combobox"
        value={value}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy ? `${labelledBy} ${valueId}` : undefined}
        aria-activedescendant={open && !searchable && visible.length > 0 ? optionId(current) : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onTriggerKey}
        onBlur={onBlur}
        className={`flex h-11 items-center justify-between gap-2 text-left ${FIELD_CLASS} ${open ? 'border-gold-500' : ''}`}
      >
        <span id={valueId} className={`truncate ${selected ? '' : 'text-slate-400'}`}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown aria-hidden="true" size={16} className={`shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {name && <input type="hidden" name={name} value={value} />}
      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-field border border-ink-800/12 bg-paper shadow-lift">
          {searchable && (
            <div className="relative border-b border-ink-800/8 p-2">
              <Search aria-hidden="true" size={14} className="pointer-events-none absolute left-4.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchRef}
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={visible.length > 0 ? optionId(current) : undefined}
                aria-label="Search options"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onListKey}
                className="h-9 w-full rounded-lg bg-slate-050 pl-8 pr-2 text-sm text-ink-800 placeholder:text-slate-400"
                placeholder="Search"
              />
            </div>
          )}
          <ul ref={listRef} id={listId} role="listbox" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : ariaLabel} className="max-h-64 overflow-y-auto py-1" tabIndex={-1}>
            {visible.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No matches</li>}
            {visible.map((o, i) => (
              <li
                key={o.value}
                id={optionId(i)}
                role="option"
                aria-selected={o.value === value}
                data-index={i}
                data-value={o.value}
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setActive(i)}
                onClick={(e) => {
                  e.preventDefault();
                  choose(o);
                }}
                className={`mx-1 flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm ${i === current ? 'bg-slate-100 text-ink-900' : 'text-ink-800'}`}
              >
                <span className="flex flex-col">
                  <span className={o.value === value ? 'font-semibold' : ''}>{o.label}</span>
                  {o.description && <span className="text-xs text-slate-500">{o.description}</span>}
                </span>
                {o.value === value && <Check aria-hidden="true" size={15} className="shrink-0 text-gold-600" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
