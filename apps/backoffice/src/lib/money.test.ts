import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatPesos, parsePesos } from './money';

describe('money helpers', () => {
  it('parsePesos turns whole pesos into integer centavos', () => {
    expect(parsePesos('150,000')).toBe(15_000_000);
    expect(parsePesos('20000')).toBe(2_000_000);
    expect(parsePesos(' 500,000 ')).toBe(50_000_000);
    expect(parsePesos('0')).toBe(0);
  });

  it('parsePesos refuses anything that is not whole pesos', () => {
    for (const bad of ['1,50', '150000.50', '-5', '', '1e5', '12,34,567', '₱150,000', '99999999999999999999']) {
      expect(parsePesos(bad)).toBeNull();
    }
  });

  it('formatPesos shows centavos as pesos without arithmetic', () => {
    expect(formatPesos(15_000_000)).toBe('₱150,000.00');
    expect(formatPesos(8_500_000)).toBe('₱85,000.00');
    expect(formatPesos(1)).toBe('₱0.01');
    expect(formatPesos(0)).toBe('₱0.00');
    expect(formatPesos(100_000_000_000)).toBe('₱1,000,000,000.00');
    for (const bad of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1]) expect(() => formatPesos(bad)).toThrow();
  });

  it('uses no float parsing, toFixed or division (design D9)', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/lib/money.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(source).not.toMatch(/parseFloat|toFixed|\s\/\s/);
  });
});
