import { fetchApiHealth } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const health = await fetchApiHealth();

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-16">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">WhiteBank Lending · MVP</p>
        <h1 className="mt-2 text-3xl font-bold">Staff console</h1>
        <p className="mt-2 text-slate-600">
          Personal loans from application to booking. Sign-in and work queues arrive in slice 1.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-500">System status</h2>
        {health.reachable ? (
          <p className="mt-2 font-medium text-emerald-700">API reachable · status {health.status}</p>
        ) : (
          <p className="mt-2 font-medium text-red-700">
            {health.reason}. Start it with <code className="rounded bg-slate-100 px-1">pnpm --filter @whitebank/api dev</code>.
          </p>
        )}
      </section>
    </main>
  );
}
