import { Injectable } from '@nestjs/common';
import type { ESignaturePort, OfferSigned, SignOfferRequest } from '@whitebank/contracts';
import { applyWriteFault } from '../apply-write-fault';
import { KeyedStore } from '../keyed-store';
import { simNumber } from '../sim-number';
import { SimulatorFaultsService } from '../simulator-faults.service';

/** Simulated e-signature service (ADR-005, A-01): the borrower's signature of the offer, once per key. */
@Injectable()
export class ESignatureSimulator implements ESignaturePort {
  private readonly envelopes = new KeyedStore<OfferSigned>();

  constructor(private readonly faults: SimulatorFaultsService) {}

  async signOffer(req: SignOfferRequest, signal: AbortSignal): Promise<OfferSigned> {
    const reply = await applyWriteFault(this.faults.get('e-signature'), 'e-signature', signal, this.envelopes, req.idempotencyKey, () => ({
      simulated: true as const,
      envelopeId: simNumber('SIM-ENV'),
      signedAt: new Date().toISOString(),
    }));
    return reply as OfferSigned; // `malformed` deliberately returns the wrong shape
  }

  /** Test inspection only. */
  recordFor(key: string): OfferSigned | undefined {
    return this.envelopes.get(key);
  }

  count(): number {
    return this.envelopes.count();
  }
}
