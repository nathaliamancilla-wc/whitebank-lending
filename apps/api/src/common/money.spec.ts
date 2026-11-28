import { isWholePesos } from './money';

describe('money', () => {
  it('isWholePesos accepts whole-peso centavo integers only', () => {
    expect(isWholePesos(2_000_000)).toBe(true);
    expect(isWholePesos(0)).toBe(true);
    expect(isWholePesos(2_000_050)).toBe(false);
    expect(isWholePesos(2_000_000.5)).toBe(false);
    expect(isWholePesos(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
    expect(isWholePesos(Number.NaN)).toBe(false);
    expect(isWholePesos('2000000')).toBe(false);
  });
});
