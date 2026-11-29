import { Compass } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { APP_NAME, APP_OWNER, BrandMark } from '@/components/shell/brand-mark';
import { buttonClass } from '@/components/ui/button';

export const metadata: Metadata = { title: `Page not found · ${APP_NAME}` };

/**
 * The one page for an address the console does not have (staff-console,
 * "Unknown pages show a not-found page"; design D11). It needs no session:
 * `/` sends a signed-in user to their own queue, and the proxy sends anyone
 * without a session to sign-in first.
 */
export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <section className="flex w-full max-w-lg flex-col items-center gap-3 rounded-card border border-ink-800/10 bg-paper px-6 py-10 text-center shadow-card">
        <p className="flex items-center gap-2 text-[12px] font-bold text-ink-700">
          <BrandMark className="h-[14px] w-6" />
          <span>
            {APP_NAME} · {APP_OWNER}
          </span>
        </p>
        <span aria-hidden="true" className="mt-2 grid h-12 w-12 place-items-center rounded-full bg-lav text-ink-700">
          <Compass size={22} />
        </span>
        <h1 className="font-display text-xl font-extrabold text-ink-800">Page not found</h1>
        <p className="text-[13.5px] text-slate-600">The page you asked for does not exist.</p>
        <Link href="/" className={buttonClass('primary', 'md', 'mt-2')}>
          Back to my work
        </Link>
      </section>
    </main>
  );
}
