/** Grade colours: A–B green, C–D gold, E red (token colours only). */
const GRADE_CLASS: Record<string, string> = {
  A: 'bg-green-700 text-paper',
  B: 'bg-green-700/80 text-paper',
  C: 'bg-gold-600 text-paper',
  D: 'bg-gold-700 text-paper',
  E: 'bg-red-700 text-paper',
};

/** A risk grade badge. The letter is the label; screen readers hear "Grade A". No grade shows "—". */
export function GradeBadge({ grade, size = 'md' }: { grade: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-10 w-10 text-lg rounded-xl' : size === 'sm' ? 'h-6 w-6 text-xs rounded-md' : 'h-7 w-7 text-sm rounded-lg';
  if (!grade) {
    return (
      <span className={`inline-grid place-items-center bg-slate-100 font-bold text-slate-400 ${box}`} data-grade="none">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Not graded</span>
      </span>
    );
  }
  return (
    <span className={`inline-grid place-items-center font-extrabold ${GRADE_CLASS[grade] ?? 'bg-slate-400 text-paper'} ${box}`} data-grade={grade}>
      <span className="sr-only">Grade </span>
      {grade}
    </span>
  );
}
