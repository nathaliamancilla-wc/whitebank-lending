import { Injectable } from '@nestjs/common';
import type { CreditBureauPort, CreditBureauReport } from '@whitebank/contracts';
import { applyFault } from '../apply-fault';
import { profileFor } from '../simulated-data';
import { SimulatorFaultsService } from '../simulator-faults.service';

/** Simulated credit bureau (ADR-005). Never a real provider. */
@Injectable()
export class BureauSimulator implements CreditBureauPort {
  constructor(private readonly faults: SimulatorFaultsService) {}

  async getReport(applicantId: string, signal: AbortSignal): Promise<CreditBureauReport> {
    const faulty = await applyFault(this.faults.get('bureau'), 'bureau', signal);
    if (faulty) return faulty as unknown as CreditBureauReport; // deliberately the wrong shape
    return { simulated: true, ...profileFor(applicantId).bureau };
  }
}
