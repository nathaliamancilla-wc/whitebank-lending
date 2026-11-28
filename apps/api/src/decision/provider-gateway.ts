import { Inject, Injectable } from '@nestjs/common';
import {
  CORE_BANKING_PORT,
  type CoreBankingPort,
  type CoreRelationship,
  CREDIT_BUREAU_PORT,
  type CreditBureauPort,
  type CreditBureauReport,
  KYC_AML_PORT,
  type KycAmlPort,
  type KycAmlScreening,
  type ProviderFailure,
  ProviderUnavailableError,
} from '@whitebank/contracts';
import type { ProviderResult } from './engine';

/** How long the decision waits for a provider before treating it as unavailable (ADR-005 R6; default 3000 ms). */
export const PROVIDER_TIMEOUT_MS = 'PROVIDER_TIMEOUT_MS';

export interface GatheredInputs {
  bureau: ProviderResult<CreditBureauReport>;
  kycAml: ProviderResult<KycAmlScreening>;
  core: ProviderResult<CoreRelationship>;
}

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasExactKeys = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).length === keys.length && keys.every((k) => Object.hasOwn(v, k));
const isNonNegativeSafeInteger = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

function isBureauReport(v: unknown): v is CreditBureauReport {
  return (
    isObject(v) &&
    hasExactKeys(v, ['simulated', 'fileDepth', 'monthlyObligationsCentavos', 'existingDefault', 'recentMissedPayment']) &&
    v.simulated === true &&
    (v.fileDepth === 'FULL' || v.fileDepth === 'THIN' || v.fileDepth === 'NONE') &&
    isNonNegativeSafeInteger(v.monthlyObligationsCentavos) &&
    typeof v.existingDefault === 'boolean' &&
    typeof v.recentMissedPayment === 'boolean'
  );
}

function isScreening(v: unknown): v is KycAmlScreening {
  return isObject(v) && hasExactKeys(v, ['simulated', 'sanctionsMatch']) && v.simulated === true && typeof v.sanctionsMatch === 'boolean';
}

function isRelationship(v: unknown): v is CoreRelationship {
  return (
    isObject(v) &&
    hasExactKeys(v, ['simulated', 'yearsAsCustomer', 'stableSalaryInflow']) &&
    v.simulated === true &&
    isNonNegativeSafeInteger(v.yearsAsCustomer) &&
    typeof v.stableSalaryInflow === 'boolean'
  );
}

/**
 * Calls the three providers in parallel through their ports (add-credit-decision
 * design D2). Each call is aborted after the timeout, so the whole gathering is
 * bounded by one timeout. A thrown ProviderUnavailableError, an abort, any other
 * error, or a reply that fails its strict shape check all become
 * `{ status: 'unavailable' }`: the decision then refers, never declines.
 */
@Injectable()
export class ProviderGateway {
  constructor(
    @Inject(CREDIT_BUREAU_PORT) private readonly bureau: CreditBureauPort,
    @Inject(KYC_AML_PORT) private readonly kycAml: KycAmlPort,
    @Inject(CORE_BANKING_PORT) private readonly core: CoreBankingPort,
    @Inject(PROVIDER_TIMEOUT_MS) private readonly timeoutMs: number,
  ) {}

  async gather(applicantId: string): Promise<GatheredInputs> {
    const [bureau, kycAml, core] = await Promise.all([
      this.call((signal) => this.bureau.getReport(applicantId, signal), isBureauReport),
      this.call((signal) => this.kycAml.screen(applicantId, signal), isScreening),
      this.call((signal) => this.core.getRelationship(applicantId, signal), isRelationship),
    ]);
    return { bureau, kycAml, core };
  }

  private async call<T>(request: (signal: AbortSignal) => Promise<unknown>, isValid: (v: unknown) => v is T): Promise<ProviderResult<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    // Race the provider against the abort, so a port that ignores its signal
    // still cannot hold the request past the timeout (ADR-005 R6).
    const aborted = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error('provider timed out')), { once: true });
    });
    try {
      const reply = await Promise.race([request(controller.signal), aborted]);
      return isValid(reply) ? { status: 'answered', response: reply } : { status: 'unavailable', reason: 'malformed' };
    } catch (err) {
      const reason: ProviderFailure =
        err instanceof ProviderUnavailableError ? err.reason : controller.signal.aborted ? 'timeout' : 'outage';
      return { status: 'unavailable', reason };
    } finally {
      clearTimeout(timer);
    }
  }
}
