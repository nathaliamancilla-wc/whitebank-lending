import { Injectable } from '@nestjs/common';
import type { CoreBankingPort, CoreRelationship } from '@whitebank/contracts';
import { applyFault } from '../apply-fault';
import { profileFor } from '../simulated-data';
import { SimulatorFaultsService } from '../simulator-faults.service';

/** Simulated core banking, relationship data only for now (ADR-005, A-25). Never a real provider. */
@Injectable()
export class CoreSimulator implements CoreBankingPort {
  constructor(private readonly faults: SimulatorFaultsService) {}

  async getRelationship(applicantId: string, signal: AbortSignal): Promise<CoreRelationship> {
    const faulty = await applyFault(this.faults.get('core'), 'core', signal);
    if (faulty) return faulty as unknown as CoreRelationship; // deliberately the wrong shape
    return { simulated: true, ...profileFor(applicantId).core };
  }
}
