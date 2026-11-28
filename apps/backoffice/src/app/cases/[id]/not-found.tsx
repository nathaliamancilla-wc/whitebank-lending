import Link from 'next/link';

/** Shown for a case that does not exist or that the user's role may not see (the API answers both with 404). */
export default function CaseNotFound() {
  return (
    <section className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center">
      <h1 className="text-xl font-bold">Case not found</h1>
      <p className="mt-2 text-sm text-slate-600">It does not exist, or your role does not allow you to see it.</p>
      <Link href="/" className="mt-4 inline-block text-sm underline">
        Back to my work
      </Link>
    </section>
  );
}
