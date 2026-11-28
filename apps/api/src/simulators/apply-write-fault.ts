import { type ProviderName, ProviderUnavailableError, type SimulatedFault } from '@whitebank/contracts';
import { MALFORMED_REPLY } from './apply-fault';
import type { KeyedStore } from './keyed-store';

/**
 * Runs a simulator's write under its fault mode (add-booking design D8, A-34).
 * `outage` fails before any work. Otherwise the work is done once per key and
 * remembered; then `timeout` gives no answer until the caller aborts (the
 * reply is lost, the work is kept), `malformed` answers with an unusable reply
 * (work kept), and `none` answers with the stored result.
 */
export async function applyWriteFault<T>(
  fault: SimulatedFault,
  provider: ProviderName,
  signal: AbortSignal,
  store: KeyedStore<T>,
  key: string,
  doWork: () => T,
): Promise<T | typeof MALFORMED_REPLY> {
  if (fault === 'outage') throw new ProviderUnavailableError(provider, 'outage');
  const result = store.getOrCreate(key, doWork);
  if (fault === 'timeout') {
    await new Promise<never>((_, reject) => {
      const fail = () => reject(new ProviderUnavailableError(provider, 'timeout'));
      if (signal.aborted) fail();
      else signal.addEventListener('abort', fail, { once: true });
    });
  }
  if (fault === 'malformed') return MALFORMED_REPLY;
  return result;
}
