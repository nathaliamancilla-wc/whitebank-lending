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

/** Every source file that can hold class names: `.tsx` and `.ts`, not tests (design D19). */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return isCheckedSource(path) ? [path] : [];
  });
}

export function isCheckedSource(path: string): boolean {
  return /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) && !path.endsWith('.d.ts');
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

  it('the scan covers .ts sources and skips tests', () => {
    expect(isCheckedSource('lib/status-tone.ts')).toBe(true);
    expect(isCheckedSource('components/shell/nav-config.ts')).toBe(true);
    expect(isCheckedSource('app/page.tsx')).toBe(true);
    expect(isCheckedSource('app/tokens.test.ts')).toBe(false);
    expect(isCheckedSource('app/page.test.tsx')).toBe(false);
    expect(colourProblems('lib/x.ts', "export const TONE = 'bg-amber-50';")).toEqual(['lib/x.ts: bg-amber-50 is not a token']);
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
    const problems = sourceFiles(SRC).flatMap((path) => colourProblems(relative(SRC, path), readFileSync(path, 'utf8')));
    expect(problems).toEqual([]);
  });
});
