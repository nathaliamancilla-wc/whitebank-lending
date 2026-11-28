import { REASON_CODES, REASON_LABELS } from './reason-codes';

describe('reason codes', () => {
  it('D7: every reason code the engine can produce has a label', () => {
    // 4 knockouts, 3 unavailable, 3 score-decline codes, 5 triggers; NO_BUREAU_FILE is both a trigger and a decline factor.
    expect(REASON_CODES).toHaveLength(15);
    const labels = REASON_CODES.map((c) => REASON_LABELS[c]);
    for (const [i, code] of REASON_CODES.entries()) {
      expect(labels[i].trim().length).toBeGreaterThan(10);
      expect(labels[i]).not.toBe(code);
    }
    expect(new Set(labels).size).toBe(labels.length);
    expect(REASON_LABELS.THIN_FILE).toBe('Thin bureau file: too little credit history to score confidently');
  });
});
