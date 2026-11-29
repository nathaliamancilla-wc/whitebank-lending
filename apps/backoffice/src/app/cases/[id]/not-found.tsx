import { FileText } from 'lucide-react';
import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';

/** Shown for a case that does not exist or that the user's role may not see (the API answers both with 404). */
export default function CaseNotFound() {
  return (
    <section className="mx-auto mt-6 flex max-w-lg flex-col items-center gap-3 rounded-card border border-ink-800/10 bg-paper px-6 py-10 text-center shadow-card">
      <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-lav text-ink-700">
        <FileText size={22} />
      </span>
      <h1 className="font-display text-xl font-extrabold text-ink-800">Case not found</h1>
      <p className="text-[13.5px] text-slate-600">It does not exist, or your role does not allow you to see it.</p>
      <Link href="/" className={buttonClass('primary', 'md', 'mt-2')}>
        Back to my work
      </Link>
    </section>
  );
}
