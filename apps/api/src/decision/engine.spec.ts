import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CoreRelationship, CreditBureauReport, KycAmlScreening } from '@whitebank/contracts';
import { ageOn, decide, type DecisionInputs, type ProviderResult } from './engine';
import { replay } from './replay';
import { clampScore } from './scorecard-v1';

const V1 = { ruleset: 'ruleset-v1', scorecard: 'scorecard-v1' };
const AS_OF = '2026-12-01';

type Applicant = {
  birthDate: string;
  bureau: Omit<CreditBureauReport, 'simulated'>;
  aml: Omit<KycAmlScreening, 'simulated'>;
  core: Omit<CoreRelationship, 'simulated'>;
};

/** docs/domain.md §4, in centavos. */
const SEED: Record<string, Applicant> = {
  maria: { birthDate: '1992-05-14', bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 500_000, existingDefault: false, recentMissedPayment: false }, aml: { sanctionsMatch: false }, core: { yearsAsCustomer: 6, stableSalaryInflow: true } },
  joel: { birthDate: '1999-08-02', bureau: { fileDepth: 'THIN', monthlyObligationsCentavos: 350_000, existingDefault: false, recentMissedPayment: false }, aml: { sanctionsMatch: false }, core: { yearsAsCustomer: 2, stableSalaryInflow: false } },
  ramon: { birthDate: '1985-03-21', bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 400_000, existingDefault: false, recentMissedPayment: false }, aml: { sanctionsMatch: true }, core: { yearsAsCustomer: 3, stableSalaryInflow: true } },
  lito: { birthDate: '1959-02-10', bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 200_000, existingDefault: false, recentMissedPayment: false }, aml: { sanctionsMatch: false }, core: { yearsAsCustomer: 10, stableSalaryInflow: true } },
  bea: { birthDate: '1996-07-30', bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 900_000, existingDefault: false, recentMissedPayment: true }, aml: { sanctionsMatch: false }, core: { yearsAsCustomer: 0, stableSalaryInflow: false } },
  nico: { birthDate: '1988-04-05', bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 1_800_000, existingDefault: false, recentMissedPayment: false }, aml: { sanctionsMatch: false }, core: { yearsAsCustomer: 4, stableSalaryInflow: true } },
};

const answered = <T>(response: T): ProviderResult<T & { simulated: true }> => ({ status: 'answered', response: { ...response, simulated: true } });
const down = { status: 'unavailable', reason: 'outage' } as const;

function inputs(
  who: keyof typeof SEED,
  amountPesos: number,
  tenorMonths: number,
  incomePesos: number,
  overrides: Partial<Pick<DecisionInputs, 'bureau' | 'kycAml' | 'core'>> & { birthDate?: string } = {},
): DecisionInputs {
  const a = SEED[who];
  return {
    application: {
      amountCentavos: amountPesos * 100,
      tenorMonths,
      declaredMonthlyIncomeCentavos: incomePesos * 100,
      birthDate: overrides.birthDate ?? a.birthDate,
      asOfDate: AS_OF,
    },
    bureau: overrides.bureau ?? answered(a.bureau),
    kycAml: overrides.kycAml ?? answered(a.aml),
    core: overrides.core ?? answered(a.core),
  };
}

const maria150 = () => inputs('maria', 150_000, 24, 85_000);
const joel = () => inputs('joel', 200_000, 36, 45_000);
const bea = () => inputs('bea', 50_000, 12, 30_000);

describe('decision engine v1', () => {
  it('D3: seeded applicants score as docs/domain.md section 4 says', () => {
    const scored = [maria150(), joel(), bea(), inputs('maria', 400_000, 24, 85_000)].map((i) => decide(i, V1));
    expect(scored.map((r) => [r.score, r.grade])).toEqual([
      [746, 'A'],
      [612, 'C'],
      [530, 'E'],
      [726, 'B'],
    ]);
  });

  it('D3: scores are clamped', () => {
    expect([449, 450, 820, 821].map((s) => clampScore(s))).toEqual([450, 450, 820, 820]);
  });

  it('D3: good score, no trigger, amount within the limit auto-approves', () => {
    expect(decide(maria150(), V1)).toMatchObject({ outcome: 'AUTO_APPROVED', score: 746, grade: 'A', reasonCodes: [] });
  });

  it('D4: grey-zone score with a thin file refers', () => {
    expect(decide(joel(), V1)).toMatchObject({ outcome: 'REFERRED', score: 612, reasonCodes: ['SCORE_GREY_ZONE', 'THIN_FILE'] });
  });

  it('D4: no bureau file refers', () => {
    const noFile = inputs('maria', 150_000, 24, 85_000, {
      bureau: answered({ fileDepth: 'NONE' as const, monthlyObligationsCentavos: 0, existingDefault: false, recentMissedPayment: false }),
      core: answered({ yearsAsCustomer: 8, stableSalaryInflow: true }),
    });
    const r = decide(noFile, V1);
    expect(r.score).toBeGreaterThanOrEqual(700);
    expect(r.outcome).toBe('REFERRED');
    expect(r.reasonCodes).toContain('NO_BUREAU_FILE');
  });

  it('D5: a score below 600 auto-declines with its negative factors', () => {
    expect(decide(bea(), V1)).toMatchObject({
      outcome: 'AUTO_DECLINED',
      score: 530,
      grade: 'E',
      reasonCodes: ['SCORE_BELOW_THRESHOLD', 'HIGH_DTI', 'RECENT_MISSED_PAYMENT'],
    });
  });

  it('D6: a good score above the auto-approval limit refers', () => {
    expect(decide(inputs('maria', 400_000, 24, 85_000), V1)).toMatchObject({ outcome: 'REFERRED', score: 726, reasonCodes: ['AMOUNT_ABOVE_AUTO_LIMIT'] });
  });

  it('D9: DTI above 40 percent refers', () => {
    expect(decide(inputs('maria', 300_000, 12, 85_000), V1)).toMatchObject({ outcome: 'REFERRED', score: 701, grade: 'B', reasonCodes: ['DTI_ABOVE_40'] });
  });

  it('D9: DTI above 60 percent is a knockout', () => {
    expect(decide(inputs('nico', 100_000, 24, 35_000), V1)).toMatchObject({ outcome: 'AUTO_DECLINED', score: null, grade: null, reasonCodes: ['DTI_ABOVE_CAP'] });
  });

  it('D1: an existing default is a knockout, whatever the score would be', () => {
    const withDefault = inputs('maria', 150_000, 24, 85_000, { bureau: answered({ ...SEED.maria.bureau, existingDefault: true }) });
    const r = decide(withDefault, V1);
    expect(r).toMatchObject({ outcome: 'AUTO_DECLINED', score: null, grade: null, reasonCodes: ['EXISTING_DEFAULT'] });
    expect(r.ruleResults.find((x) => x.rule === 'EXISTING_DEFAULT')?.result).toBe('fail');
  });

  it('D1: a sanctions hit auto-declines without a score', () => {
    expect(decide(inputs('ramon', 50_000, 12, 60_000), V1)).toMatchObject({ outcome: 'AUTO_DECLINED', score: null, reasonCodes: ['SANCTIONS_MATCH'] });
  });

  it('D2: age outside 21 to 65 is a knockout', () => {
    expect(decide(inputs('lito', 80_000, 24, 40_000), V1)).toMatchObject({ outcome: 'AUTO_DECLINED', score: null, reasonCodes: ['AGE_OUT_OF_RANGE'] });
    // Ages from date parts, across a birthday: born 2005-12-01 is 21 on 2026-12-01, 20 the day before.
    expect(ageOn('2005-12-01', '2026-12-01')).toBe(21);
    expect(ageOn('2005-12-02', '2026-12-01')).toBe(20);
    const at = (birthDate: string) => decide(inputs('maria', 150_000, 24, 85_000, { birthDate }), V1).reasonCodes;
    expect(at('2005-12-01')).not.toContain('AGE_OUT_OF_RANGE'); // 21
    expect(at('2005-12-02')).toContain('AGE_OUT_OF_RANGE'); // 20
    expect(at('1961-12-01')).not.toContain('AGE_OUT_OF_RANGE'); // 65
    expect(at('1960-12-01')).toContain('AGE_OUT_OF_RANGE'); // 66
  });

  it('X1: a knockout that can still be checked declines despite an outage', () => {
    expect(decide(inputs('lito', 80_000, 24, 40_000, { bureau: down }), V1)).toMatchObject({ outcome: 'AUTO_DECLINED', reasonCodes: ['AGE_OUT_OF_RANGE'] });
    expect(decide(inputs('ramon', 50_000, 12, 60_000, { bureau: down }), V1)).toMatchObject({ outcome: 'AUTO_DECLINED', reasonCodes: ['SANCTIONS_MATCH'] });
  });

  it('X1: provider failure alone refers with its codes', () => {
    const cases: [Partial<Pick<DecisionInputs, 'bureau' | 'kycAml' | 'core'>>, string[], boolean][] = [
      [{ bureau: down }, ['BUREAU_UNAVAILABLE'], false],
      [{ kycAml: down }, ['AML_UNAVAILABLE'], true],
      [{ core: down }, ['CORE_UNAVAILABLE'], false],
      [{ bureau: down, kycAml: down, core: down }, ['BUREAU_UNAVAILABLE', 'AML_UNAVAILABLE', 'CORE_UNAVAILABLE'], false],
    ];
    for (const [providers, codes, scored] of cases) {
      const r = decide(inputs('maria', 150_000, 24, 85_000, providers), V1);
      expect(r.outcome).toBe('REFERRED');
      expect(r.reasonCodes).toEqual(codes);
      expect(r.score === null).toBe(!scored);
    }
  });

  it('X1: an outage referral keeps the triggers that can still be checked', () => {
    expect(decide(inputs('maria', 400_000, 24, 85_000, { bureau: down }), V1)).toMatchObject({
      outcome: 'REFERRED',
      score: null,
      reasonCodes: ['BUREAU_UNAVAILABLE', 'AMOUNT_ABOVE_AUTO_LIMIT'],
    });
    expect(decide(inputs('joel', 200_000, 36, 45_000, { kycAml: down }), V1)).toMatchObject({
      outcome: 'REFERRED',
      score: 612,
      reasonCodes: ['AML_UNAVAILABLE', 'SCORE_GREY_ZONE', 'THIN_FILE'],
    });
    expect(decide(inputs('bea', 50_000, 12, 30_000, { kycAml: down }), V1)).toMatchObject({
      outcome: 'REFERRED',
      score: 530,
      reasonCodes: ['AML_UNAVAILABLE', 'DTI_ABOVE_40'],
    });
  });

  it('D8: the engine is pure', () => {
    for (const i of [maria150(), joel(), bea(), inputs('maria', 400_000, 24, 85_000, { bureau: down })]) {
      expect(decide(i, V1)).toEqual(decide(structuredClone(i), V1));
      expect(replay({ inputs: i, rulesetVersion: 'ruleset-v1', scorecardVersion: 'scorecard-v1' })).toEqual(decide(i, V1));
    }
    for (const file of ['engine.ts', 'ruleset-v1.ts', 'scorecard-v1.ts']) {
      const source = readFileSync(join(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(source).not.toMatch(/\bDate\b|Math\.random|\bfetch\b|process\.env/);
      const imports = [...source.matchAll(/^import\s+(type\s+)?[\s\S]*?from\s+'([^']+)'/gm)].map((m) => ({ typeOnly: Boolean(m[1]), from: m[2] }));
      for (const imp of imports) {
        const allowed = imp.from.startsWith('./') || imp.from === '../common/money' || (imp.typeOnly && imp.from === '@whitebank/contracts');
        expect({ file, ...imp, allowed }).toEqual({ file, ...imp, allowed: true });
      }
    }
  });

  it('refuses unknown versions', () => {
    expect(() => decide(maria150(), { ruleset: 'ruleset-v9', scorecard: 'scorecard-v1' })).toThrow('Unknown decision versions');
  });
});
