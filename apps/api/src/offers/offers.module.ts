import { Module } from '@nestjs/common';
import { CasesModule } from '../cases/cases.module';
import { OffersController } from './offers.controller';
import { OffersService } from './offers.service';

/** The offer and the simulated borrower's answer (loan-offers spec). Ports come from the global SimulatorsModule. */
@Module({
  imports: [CasesModule],
  controllers: [OffersController],
  providers: [OffersService],
})
export class OffersModule {}
