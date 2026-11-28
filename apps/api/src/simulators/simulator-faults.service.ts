import { Injectable } from '@nestjs/common';
import type { ProviderName, SimulatedFault } from '@whitebank/contracts';

export const SIMULATORS: readonly { name: ProviderName; label: string }[] = [
  { name: 'bureau', label: 'Credit bureau' },
  { name: 'kyc-aml', label: 'KYC/AML screening' },
  { name: 'core', label: 'Core banking' },
  { name: 'e-signature', label: 'E-signature' },
  { name: 'disbursement', label: 'Disbursement' },
];
export const FAULTS: readonly SimulatedFault[] = ['none', 'outage', 'timeout', 'malformed'];

/**
 * The fault mode of each simulator (ADR-005 R4). Held in this process's memory
 * only: every mode starts as `none` and resets when the API restarts (A-26).
 */
@Injectable()
export class SimulatorFaultsService {
  private readonly modes = new Map<ProviderName, SimulatedFault>(SIMULATORS.map((s) => [s.name, 'none']));

  get(name: ProviderName): SimulatedFault {
    return this.modes.get(name) ?? 'none';
  }

  set(name: ProviderName, fault: SimulatedFault): void {
    this.modes.set(name, fault);
  }

  isSimulator(name: string): name is ProviderName {
    return this.modes.has(name as ProviderName);
  }
}
