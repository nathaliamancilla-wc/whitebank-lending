/**
 * Scorecard v1 (docs/domain.md §5.3). Deterministic, no AI (non-negotiable 7).
 * Versioned constants kept for replay (ADR-004 R2). With these factors a raw
 * total ranges from 475 to 768, so the clamp guards later versions.
 */
export type Grade = 'A' | 'B' | 'C' | 'D' | 'E';

export const SCORECARD_V1 = {
  version: 'scorecard-v1',
  base: 560,
  pointsPerYearAsCustomer: 11,
  maxYearsCounted: 8,
  bureauFile: { FULL: 45, THIN: 5, NONE: -10 },
  /** DTI bands, checked in order: below 25% +45, below 35% +25, below 45% 0, otherwise -35. */
  dtiBands: [
    { belowPercent: 25, points: 45 },
    { belowPercent: 35, points: 25 },
    { belowPercent: 45, points: 0 },
  ],
  dtiOtherwisePoints: -35,
  stableSalaryInflow: 30,
  recentMissedPayment: -40,
  min: 450,
  max: 820,
  /** Lowest score for each grade; below the last, E. */
  grades: [
    { grade: 'A', from: 740 },
    { grade: 'B', from: 700 },
    { grade: 'C', from: 600 },
    { grade: 'D', from: 560 },
  ] as { grade: Grade; from: number }[],
} as const;

export type Scorecard = typeof SCORECARD_V1;

export const SCORECARDS: Readonly<Record<string, Scorecard>> = { [SCORECARD_V1.version]: SCORECARD_V1 };

export function clampScore(raw: number, card: Scorecard = SCORECARD_V1): number {
  return Math.min(card.max, Math.max(card.min, raw));
}

export function gradeFor(score: number, card: Scorecard = SCORECARD_V1): Grade {
  return card.grades.find((g) => score >= g.from)?.grade ?? 'E';
}
