/**
 * Port interfaces for every external system the lending workflow talks to.
 *
 * Rule (to be fixed in ADR-005): workflow and decision code depend only on these
 * interfaces, never on a concrete provider. Each port gets a simulated provider
 * with a way to trigger failures (outage, timeout, malformed reply).
 *
 * Ports: CreditBureauPort, KycAmlPort, CoreBankingPort (relationship data and
 * booking) in providers.ts; ESignaturePort, DisbursementPort in booking.ts.
 */

/** How a provider is running. This MVP only ever runs simulated providers. */
export type ProviderMode = 'simulated';

/** Failure modes every simulated provider can be switched into. */
export type SimulatedFault = 'none' | 'outage' | 'timeout' | 'malformed';

export * from './providers';
export * from './booking';
