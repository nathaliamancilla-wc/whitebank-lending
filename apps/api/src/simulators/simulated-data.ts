import type { CoreRelationship, CreditBureauReport, KycAmlScreening } from '@whitebank/contracts';
import { SEED_APPLICANTS } from '../database/seed/applicants';

type Profile = {
  bureau: Omit<CreditBureauReport, 'simulated'>;
  kycAml: Omit<KycAmlScreening, 'simulated'>;
  core: Omit<CoreRelationship, 'simulated'>;
};

/** docs/domain.md §4 per seeded applicant, money in integer centavos. Synthetic people. */
const BY_NAME: Record<string, Profile> = {
  'Maria Santos': { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 500_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 6, stableSalaryInflow: true } },
  'Joel Reyes': { bureau: { fileDepth: 'THIN', monthlyObligationsCentavos: 350_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 2, stableSalaryInflow: false } },
  'Ramon Cruz': { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 400_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: true }, core: { yearsAsCustomer: 3, stableSalaryInflow: true } },
  'Lito Garcia': { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 200_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 10, stableSalaryInflow: true } },
  'Bea Flores': { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 900_000, existingDefault: false, recentMissedPayment: true }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 0, stableSalaryInflow: false } },
  'Nico Ramos': { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 1_800_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 4, stableSalaryInflow: true } },
  // Good profiles on purpose, so the age knockout is visibly what declines Kyla and Paul (D1).
  'Kyla Mendoza': { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 100_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 1, stableSalaryInflow: true } },
  'Paul Villanueva': { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 150_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 2, stableSalaryInflow: true } },
  'Ana Dizon': { bureau: { fileDepth: 'FULL', monthlyObligationsCentavos: 200_000, existingDefault: false, recentMissedPayment: false }, kycAml: { sanctionsMatch: false }, core: { yearsAsCustomer: 3, stableSalaryInflow: true } },
};

/** An applicant the providers have never heard of: no file, no match, not a customer. */
const UNKNOWN: Profile = {
  bureau: { fileDepth: 'NONE', monthlyObligationsCentavos: 0, existingDefault: false, recentMissedPayment: false },
  kycAml: { sanctionsMatch: false },
  core: { yearsAsCustomer: 0, stableSalaryInflow: false },
};

const BY_ID = new Map(SEED_APPLICANTS.map((a) => [a.id, BY_NAME[a.fullName]]));

export function profileFor(applicantId: string): Profile {
  return BY_ID.get(applicantId) ?? UNKNOWN;
}
