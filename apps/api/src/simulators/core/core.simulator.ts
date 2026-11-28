import { Injectable } from '@nestjs/common';
import type { BookedLoan, BookLoanRequest, CoreBankingPort, CoreRelationship } from '@whitebank/contracts';
import { manilaDate } from '../../common/manila-date';
import { addOnInterestCentavos, addOnScheduleAmounts } from '../../common/money';
import { applyFault } from '../apply-fault';
import { applyWriteFault } from '../apply-write-fault';
import { KeyedStore } from '../keyed-store';
import { simNumber } from '../sim-number';
import { profileFor } from '../simulated-data';
import { SimulatorFaultsService } from '../simulator-faults.service';
import { dueDates } from './due-dates';

/**
 * Simulated core banking (ADR-005): relationship data for the decision (A-25)
 * and loan booking. The core owns interest and schedule calculation (ADR-001
 * R6), through the one money module (R5), and remembers every booking key
 * (ADR-003 R2). Never a real provider.
 */
@Injectable()
export class CoreSimulator implements CoreBankingPort {
  private readonly bookings = new KeyedStore<BookedLoan>();

  constructor(private readonly faults: SimulatorFaultsService) {}

  async getRelationship(applicantId: string, signal: AbortSignal): Promise<CoreRelationship> {
    const faulty = await applyFault(this.faults.get('core'), 'core', signal);
    if (faulty) return faulty as unknown as CoreRelationship; // deliberately the wrong shape
    return { simulated: true, ...profileFor(applicantId).core };
  }

  async bookLoan(req: BookLoanRequest, signal: AbortSignal): Promise<BookedLoan> {
    const reply = await applyWriteFault(this.faults.get('core'), 'core', signal, this.bookings, req.idempotencyKey, () => this.book(req));
    return reply as BookedLoan; // `malformed` deliberately returns the wrong shape
  }

  /** Test inspection only: what the core holds for a key. */
  recordFor(key: string): BookedLoan | undefined {
    return this.bookings.get(key);
  }

  count(): number {
    return this.bookings.count();
  }

  private book(req: BookLoanRequest): BookedLoan {
    const interest = addOnInterestCentavos(req.principalCentavos, req.monthlyRateBp, req.tenorMonths);
    const bookingDate = manilaDate(new Date());
    const dates = dueDates(bookingDate, req.tenorMonths);
    const rows = addOnScheduleAmounts(req.principalCentavos, interest, req.tenorMonths);
    return {
      simulated: true,
      accountNumber: simNumber('SIM-PL'),
      bookingDate,
      principalCentavos: req.principalCentavos,
      interestCentavos: interest,
      totalCentavos: req.principalCentavos + interest,
      monthlyRateBp: req.monthlyRateBp,
      tenorMonths: req.tenorMonths,
      schedule: rows.map((r, i) => ({ installmentNumber: i + 1, dueDate: dates[i], ...r })),
    };
  }
}
