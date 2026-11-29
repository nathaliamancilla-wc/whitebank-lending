'use client';

import { useEffect, useState } from 'react';

/** How far below the top of the window a section counts as "being read" (the top bar and this menu sit above it). */
const READING_LINE = 180;

/**
 * A sticky in-page section menu that looks like tabs but never hides content
 * (A-61): each item is a plain anchor to a section that is always rendered.
 * The item for the section being read is highlighted as the page scrolls;
 * without JavaScript the anchors still work.
 */
export function SectionNav({ sections, label = 'Sections' }: { sections: { id: string; label: string }[]; label?: string }) {
  const [current, setCurrent] = useState(sections[0]?.id);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let reading = sections[0]?.id;
      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= READING_LINE) reading = s.id;
      }
      // At the very bottom the last sections may never reach the line; the last one in the main column wins.
      if (atBottom) {
        const visible = sections.filter((s) => {
          const r = document.getElementById(s.id)?.getBoundingClientRect();
          return r && r.top < window.innerHeight && r.bottom > READING_LINE;
        });
        const mainColumn = visible.filter((s) => s.id !== 'history');
        reading = (mainColumn.at(-1) ?? visible.at(-1))?.id ?? reading;
      }
      setCurrent(reading);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    frame = requestAnimationFrame(update); // also on load, e.g. when the page opens at #referral
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [sections]);

  return (
    <nav aria-label={label} className="max-w-full overflow-x-auto">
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
