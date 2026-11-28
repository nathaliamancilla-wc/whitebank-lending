import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { formatCaseReference } from '../cases/case.view';
import { LoanCase } from '../cases/loan-case.entity';
import { DecisionRecord } from '../decision/decision-record.entity';
import { REASON_LABELS } from '../decision/reason-codes';
import type { ReferralQueueItem } from './queue.response';

@Injectable()
export class QueuesService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /** REFERRED cases the officer created, newest first, with their latest decision's reasons (A-27). */
  async referrals(officerId: string): Promise<ReferralQueueItem[]> {
    const cases = await this.ds.getRepository(LoanCase).find({
      where: { createdBy: officerId, status: 'REFERRED' },
      relations: { applicant: true },
      order: { createdAt: 'DESC', caseNumber: 'DESC' },
    });
    const items: ReferralQueueItem[] = [];
    for (const c of cases) {
      const decision = await this.ds.getRepository(DecisionRecord).findOne({ where: { caseId: c.id }, order: { decidedAt: 'DESC' } });
      items.push({
        id: c.id,
        reference: formatCaseReference(c.caseNumber),
        applicantName: c.applicant?.fullName ?? '',
        amountCentavos: c.amountCentavos,
        tenorMonths: c.tenorMonths,
        reasons: (decision?.reasonCodes ?? []).map((code) => ({ code, label: REASON_LABELS[code] })),
        decidedAt: (decision?.decidedAt ?? c.updatedAt).toISOString(),
      });
    }
    return items;
  }
}
