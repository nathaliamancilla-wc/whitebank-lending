import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type ProviderFailure, type ProviderResult, ProviderUnavailableError } from '@whitebank/contracts';

/** Injection token: how long any caller waits for a provider before treating it as unavailable (ADR-005 R6). */
export const PROVIDER_TIMEOUT_MS = 'PROVIDER_TIMEOUT_MS';

/** Default provider timeout (ADR-005 R6). Overridden by SIMULATOR_TIMEOUT_MS, e.g. in tests. */
export const DEFAULT_PROVIDER_TIMEOUT_MS = 3000;

/**
 * Calls a provider through its port, bounded by `timeoutMs` (add-booking design
 * D6, moved here from the decision's provider gateway). The call is aborted
 * after the timeout and raced against the abort, so a port that ignores its
 * signal still cannot hold the request. A thrown ProviderUnavailableError, an
 * abort, any other error the port throws, or a reply that fails `isValid` all
 * become `{ status: 'unavailable' }`, never an answer.
 */
export async function callBounded<T>(
  request: (signal: AbortSignal) => Promise<unknown>,
  isValid: (v: unknown) => v is T,
  timeoutMs: number,
): Promise<ProviderResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const aborted = new Promise<never>((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(new Error('provider timed out')), { once: true });
  });
  try {
    const reply = await Promise.race([request(controller.signal), aborted]);
    return isValid(reply) ? { status: 'answered', response: reply } : { status: 'unavailable', reason: 'malformed' };
  } catch (err) {
    const reason: ProviderFailure = err instanceof ProviderUnavailableError ? err.reason : controller.signal.aborted ? 'timeout' : 'outage';
    return { status: 'unavailable', reason };
  } finally {
    clearTimeout(timer);
  }
}

/** Provides PROVIDER_TIMEOUT_MS to every module that calls providers (decision, offers, booking). */
@Global()
@Module({
  providers: [
    {
      provide: PROVIDER_TIMEOUT_MS,
      inject: [ConfigService],
      useFactory: (config: ConfigService): number => {
        const raw = config.get<string>('SIMULATOR_TIMEOUT_MS');
        const ms = raw === undefined || raw === '' ? DEFAULT_PROVIDER_TIMEOUT_MS : Number(raw);
        if (!Number.isSafeInteger(ms) || ms <= 0) throw new Error('SIMULATOR_TIMEOUT_MS must be a positive whole number of milliseconds.');
        return ms;
      },
    },
  ],
  exports: [PROVIDER_TIMEOUT_MS],
})
export class ProviderCallModule {}
