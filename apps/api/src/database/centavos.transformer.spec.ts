import { centavosTransformer } from './centavos.transformer';

describe('centavosTransformer', () => {
  it('reads a BIGINT string as an integer number', () => {
    expect(centavosTransformer.from('100000000')).toBe(100000000);
    expect(centavosTransformer.from(null)).toBeNull();
  });

  it('refuses values beyond the safe integer range or with decimals', () => {
    expect(() => centavosTransformer.from('9007199254740993')).toThrow();
    expect(() => centavosTransformer.from('12.5')).toThrow();
    expect(() => centavosTransformer.to(12.5)).toThrow();
  });
});
