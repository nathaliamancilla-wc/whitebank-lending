import { ForbiddenException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { CaseTransitionService } from '../cases/case-transition.service';
import type { CasesService } from '../cases/cases.service';
import type { BookingSteps } from './booking-steps';
import { BookingService } from './booking.service';

describe('BookingService role check (add-simulator-admin design D10)', () => {
  it('R4: booking actions refuse the testing account in the service', async () => {
    // Every dependency throws if touched: the refusal must come first.
    const untouched = new Proxy({}, { get: () => { throw new Error('touched a dependency'); } });
    const service = new BookingService(untouched as DataSource, untouched as CasesService, untouched as CaseTransitionService, untouched as BookingSteps);
    const admin = { id: 'u-admin', role: 'TEST_ADMIN' as const };
    const trace = { requestId: 'req-1', method: 'POST', route: '/cases/:id/booking' };
    const id = '3b7c1f0e-2a4d-4e6f-8a1b-2c3d4e5f6a7b';
    const calls = [
      () => service.prepare(id, admin, trace),
      () => service.reject(id, 'reason', admin, trace),
      () => service.approve(id, admin, trace),
      () => service.retryBooking(id, admin, trace),
      () => service.retryDisbursement(id, admin, trace),
    ];
    for (const call of calls) {
      await expect(call()).rejects.toThrow(ForbiddenException);
      await expect(call()).rejects.toThrow('Your role does not allow this action.');
    }
  });
});
