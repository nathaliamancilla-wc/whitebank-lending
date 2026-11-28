import { Module } from '@nestjs/common';
import { CasesModule } from '../cases/cases.module';
import { ReferralsController } from './referrals.controller';
import { ReferralsService } from './referrals.service';

/** Referral review: recommendation, approval and decline (referral-approval spec). */
@Module({
  imports: [CasesModule],
  controllers: [ReferralsController],
  providers: [ReferralsService],
})
export class ReferralsModule {}
