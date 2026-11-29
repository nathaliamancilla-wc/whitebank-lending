'use client';

import { useEffect, useState } from 'react';

/**
 * A sticky in-page section menu that looks like tabs but never hides content
 * (A-61): each item is a plain anchor to a section that is always rendered.
 * The item for the section in view is highlighted where the browser supports
 * IntersectionObserver; without it the anchors still work.
 */
export function SectionNav({ sections, label = 'Sections' }: { sections: { id: string; label: string }[]; label?: string }) {
  const [current, setCurrent] = useState(sections[0]?.id);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const visible = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(e.target.id, e.isIntersecting);
        const first = sections.find((s) => visible.get(s.id));
        if (first) setCurrent(first.id);
      },
      { rootMargin: '-180px 0px -55% 0px' },
    );
    for (const s of sections) {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [sections]);

  return (
    <nav aria-label={label} className="overflow-x-auto">
      <ul className="inline-flex gap-0.5 rounded-xl border border-ink-800/10 bg-slate-100 p-1">
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={current === s.id ? 'location' : undefined}
              onClick={() => setCurrent(s.id)}
              className={`block whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] ${
                current === s.id ? 'bg-paper font-bold text-ink-800 shadow-card' : 'font-medium text-slate-600 hover:text-ink-800'
              }`}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
