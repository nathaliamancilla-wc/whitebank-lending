import { Module } from '@nestjs/common';
import { CasesModule } from '../cases/cases.module';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { BookingSteps } from './booking-steps';

/** Maker-checker booking, the core and disbursement steps, failures and retries (loan-booking spec). Ports come from the global SimulatorsModule. */
@Module({
  imports: [CasesModule],
  controllers: [BookingController],
  providers: [BookingService, BookingSteps],
})
export class BookingModule {}
