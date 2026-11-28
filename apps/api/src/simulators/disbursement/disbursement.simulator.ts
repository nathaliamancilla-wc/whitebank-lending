import { Injectable } from '@nestjs/common';
import type { Disbursed, DisbursementPort, DisburseRequest } from '@whitebank/contracts';
import { applyWriteFault } from '../apply-write-fault';
import { KeyedStore } from '../keyed-store';
import { simNumber } from '../sim-number';
import { SimulatorFaultsService } from '../simulator-faults.service';

/** Simulated disbursement service (ADR-005): pays the principal, once per key (ADR-003 R2). No money moves. */
@Injectable()
export class DisbursementSimulator implements DisbursementPort {
  private readonly disbursements = new KeyedStore<Disbursed>();

  constructor(private readonly faults: SimulatorFaultsService) {}

  async disburse(req: DisburseRequest, signal: AbortSignal): Promise<Disbursed> {
    const reply = await applyWriteFault(this.faults.get('disbursement'), 'disbursement', signal, this.disbursements, req.idempotencyKey, () => ({
      simulated: true as const,
      reference: simNumber('SIM-DSB'),
      amountCentavos: req.amountCentavos,
      disbursedAt: new Date().toISOString(),
    }));
    return reply as Disbursed; // `malformed` deliberately returns the wrong shape
  }

  /** Test inspection only. */
  recordFor(key: string): Disbursed | undefined {
    return this.disbursements.get(key);
  }

  count(): number {
    return this.disbursements.count();
  }
}
