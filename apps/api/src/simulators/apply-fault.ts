import { type ProviderName, ProviderUnavailableError, type SimulatedFault } from '@whitebank/contracts';

/** An answer that fails every shape check (ADR-005 R4 `malformed`). */
export const MALFORMED_REPLY = { simulated: true, unexpected: 'shape' } as const;

/**
 * Applies a simulator's fault mode before it answers. `outage` throws at once;
 * `timeout` waits until the caller's signal aborts (so no timer is left
 * behind); `malformed` returns an unusable reply; `none` returns null so the
 * simulator answers normally.
 */
export async function applyFault(fault: SimulatedFault, provider: ProviderName, signal: AbortSignal): Promise<typeof MALFORMED_REPLY | null> {
  if (fault === 'outage') throw new ProviderUnavailableError(provider, 'outage');
  if (fault === 'malformed') return MALFORMED_REPLY;
  if (fault === 'timeout') {
    await new Promise<never>((_, reject) => {
      const fail = () => reject(new ProviderUnavailableError(provider, 'timeout'));
      if (signal.aborted) fail();
      else signal.addEventListener('abort', fail, { once: true });
    });
  }
  return null;
}
