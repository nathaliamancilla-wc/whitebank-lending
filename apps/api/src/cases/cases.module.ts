import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApplicantsModule } from '../applicants/applicants.module';
import { CaseHistoryEntry } from './case-history-entry.entity';
import { CaseTransitionService } from './case-transition.service';
import { CasesController } from './cases.controller';
import { CasesService } from './cases.service';
import { LoanCase } from './loan-case.entity';

/** Loan cases: creation, reading, status transitions and history (design D1). */
@Module({
  imports: [TypeOrmModule.forFeature([LoanCase, CaseHistoryEntry]), ApplicantsModule],
  controllers: [CasesController],
  providers: [CaseTransitionService, CasesService],
  exports: [CaseTransitionService],
})
export class CasesModule {}
