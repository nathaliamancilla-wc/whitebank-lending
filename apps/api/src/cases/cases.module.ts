import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApplicantsModule } from '../applicants/applicants.module';
import { DecisionModule } from '../decision/decision.module';
import { CaseDecisionService } from './case-decision.service';
import { CaseHistoryEntry } from './case-history-entry.entity';
import { CaseTransitionService } from './case-transition.service';
import { CasesController } from './cases.controller';
import { CasesService } from './cases.service';
import { LoanCase } from './loan-case.entity';

/** Loan cases: creation, reading, status transitions and history (design D1). */
@Module({
  imports: [TypeOrmModule.forFeature([LoanCase, CaseHistoryEntry]), ApplicantsModule, DecisionModule],
  controllers: [CasesController],
  providers: [CaseTransitionService, CasesService, CaseDecisionService],
  exports: [CaseTransitionService, CaseDecisionService, CasesService],
})
export class CasesModule {}
