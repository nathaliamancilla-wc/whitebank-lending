import { Injectable } from '@nestjs/common';
import type { KycAmlPort, KycAmlScreening } from '@whitebank/contracts';
import { applyFault } from '../apply-fault';
import { profileFor } from '../simulated-data';
import { SimulatorFaultsService } from '../simulator-faults.service';

/** Simulated KYC/AML screening (ADR-005). Never a real provider. */
@Injectable()
export class KycAmlSimulator implements KycAmlPort {
  constructor(private readonly faults: SimulatorFaultsService) {}

  async screen(applicantId: string, signal: AbortSignal): Promise<KycAmlScreening> {
    const faulty = await applyFault(this.faults.get('kyc-aml'), 'kyc-aml', signal);
    if (faulty) return faulty as unknown as KycAmlScreening; // deliberately the wrong shape
    return { simulated: true, ...profileFor(applicantId).kycAml };
  }
}
