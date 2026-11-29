import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Keeps the console on the WhiteBank tokens (refresh-backoffice-ui design D1):
 * no raw colour literals in components, and every colour utility names a
 * token defined in globals.css. Tailwind's default palette is cleared there,
 * so an unknown colour class would silently render nothing; this test makes it
 * fail loudly instead.
 */

const SRC = join(__dirname, '..');
const CSS = readFileSync(join(__dirname, 'globals.css'), 'utf8');

/** Colour names defined as `--color-<name>` in globals.css, e.g. `ink-800`, `cloud`, `lav-soft`. */
const TOKENS = new Set([...CSS.matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]));

const COLOUR_PREFIX = '(?:bg|text|border(?:-[trblxy])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|divide|placeholder|caret|accent|decoration)';
/** `bg-gold-050`, `hover:text-ink-800`, `border-l-red-700/40`: a colour with a numeric shade. */
const SHADED = new RegExp(`(?<![\\w-])${COLOUR_PREFIX}-([a-z]+)-(\\d{2,3})(?:\\/\\d+)?(?![\\w-])`, 'g');
/** Colour keywords that are not tokens. */
const FORBIDDEN_KEYWORD = new RegExp(`(?<![\\w-])${COLOUR_PREFIX}-(white|black)(?:\\/\\d+)?(?![\\w-])`, 'g');
const HEX = /#[0-9a-fA-F]{3,8}(?![\w-])/g;
const FUNCTIONAL = /\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/g;

/**
 * Pages still on the old styling while the refresh lands group by group. Every
 * other file, including every new one, is checked. It only shrinks; task 8.1
 * deletes it.
 */
const NOT_YET_MIGRATED = new Set([
  'app/cases/[id]/action-button.tsx',
  'app/cases/[id]/approval-actions.tsx',
  'app/cases/[id]/booking-section.tsx',
  'app/cases/[id]/case-detail.tsx',
  'app/cases/[id]/loan-account-section.tsx',
  'app/cases/[id]/not-found.tsx',
  'app/cases/[id]/offer-section.tsx',
  'app/cases/[id]/recommendation-form.tsx',
  'app/cases/[id]/referral-section.tsx',
  'app/cases/[id]/run-decision-button.tsx',
  'app/cases/my-applications.tsx',
  'app/cases/new/application-form.tsx',
  'app/queues/queue-view.tsx',
  'app/sign-in/sign-in-form.tsx',
  'app/sign-in/sign-in-view.tsx',
  'app/simulators/simulator-controls.tsx',
  'components/app-header.tsx',
  'components/confirm-dialog.tsx',
  'components/role-not-allowed.tsx',
]);

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return path.endsWith('.tsx') && !path.endsWith('.test.tsx') ? [path] : [];
  });
}

/** Problems in one file's source, as "file: what" strings. */
export function colourProblems(file: string, source: string): string[] {
  const problems: string[] = [];
  for (const m of source.matchAll(SHADED)) if (!TOKENS.has(`${m[1]}-${m[2]}`)) problems.push(`${file}: ${m[0]} is not a token`);
  for (const m of source.matchAll(FORBIDDEN_KEYWORD)) problems.push(`${file}: ${m[0]} is not a token (use paper or ink)`);
  for (const m of source.matchAll(HEX)) problems.push(`${file}: raw colour ${m[0]}`);
  for (const m of source.matchAll(FUNCTIONAL)) problems.push(`${file}: raw colour ${m[0]}…`);
  return problems;
}

describe('design tokens', () => {
  it('globals.css defines the WhiteBank tokens', () => {
    for (const t of ['ink-800', 'ink-900', 'cloud', 'paper', 'lav', 'gold-500', 'green-700', 'red-700', 'blue-700']) expect(TOKENS.has(t)).toBe(true);
  });

  it('the checker catches what it should', () => {
    expect(colourProblems('x', 'className="bg-amber-50 text-ink-800"')).toEqual(['x: bg-amber-50 is not a token']);
    expect(colourProblems('x', 'className="hover:bg-red-600/40"')).toHaveLength(1);
    expect(colourProblems('x', 'className="bg-white"')).toHaveLength(1);
    expect(colourProblems('x', "style={{ color: '#fff' }}")).toHaveLength(1);
    expect(colourProblems('x', "style={{ color: 'rgba(0,0,0,.1)' }}")).toHaveLength(1);
    expect(colourProblems('x', 'className="text-sm border-b-2 bg-gold-050 ring-4 text-slate-500/80" href="#decision"')).toEqual([]);
  });

  it('components use only token colours', () => {
    const problems = tsxFiles(SRC)
      .map((path) => relative(SRC, path))
      .filter((file) => !NOT_YET_MIGRATED.has(file))
      .flatMap((file) => colourProblems(file, readFileSync(join(SRC, file), 'utf8')));
    expect(problems).toEqual([]);
  });
});
