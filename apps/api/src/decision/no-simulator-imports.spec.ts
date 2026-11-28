import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** All .ts files under `dir`, recursively. */
function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    // Production code only: tests may use simulators directly.
    return statSync(path).isDirectory() ? tsFiles(path) : path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

describe('ports only', () => {
  it('ports only: decision, case, offer and booking code never import a simulator', () => {
    const src = join(__dirname, '..');
    const files = ['decision', 'cases', 'offers', 'booking'].flatMap((dir) => tsFiles(join(src, dir)));
    expect(files.length).toBeGreaterThan(10);
    const offenders = files.filter((f) => /from\s+'[^']*simulators[^']*'/.test(readFileSync(f, 'utf8')));
    // ADR-005 R2, non-negotiable 14: workflow and decision code depend only on @whitebank/contracts ports.
    expect(offenders).toEqual([]);
  });
});
