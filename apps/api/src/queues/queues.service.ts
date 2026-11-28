import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { type DataSource, In } from 'typeorm';
import { latestPreparation } from '../cases/case-booking.view';
import type { CaseStatus } from '../cases/case-status';
import { formatCaseReference } from '../cases/case.view';
import { LoanCase } from '../cases/loan-case.entity';
import { DecisionRecord } from '../decision/decision-record.entity';
import { REASON_LABELS } from '../decision/reason-codes';
import type { BookingQueueItem, BookingStage, ReferralQueueItem } from './queue.response';

const STAGE_OF: Partial<Record<CaseStatus, BookingStage>> = {
  SIGNED: 'READY_TO_PREPARE',
  PENDING_BOOKING_CHECK: 'AWAITING_CHECK',
  BOOKING_FAILED: 'EXCEPTION',
  DISBURSEMENT_FAILED: 'EXCEPTION',
};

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

  /**
   * Cases loan operations act on (A-40): Signed (ready to prepare), Pending
   * booking check (awaiting a checker, with the maker) and the exception
   * statuses Booking failed and Disbursement failed. Newest change first.
   */
  async bookings(): Promise<BookingQueueItem[]> {
    const cases = await this.ds.getRepository(LoanCase).find({
      where: { status: In(Object.keys(STAGE_OF) as CaseStatus[]) },
      relations: { applicant: true },
      order: { updatedAt: 'DESC', caseNumber: 'DESC' },
    });
    const items: BookingQueueItem[] = [];
    for (const c of cases) {
      const prep = c.status === 'PENDING_BOOKING_CHECK' ? await latestPreparation(this.ds.manager, c.id) : null;
      items.push({
        id: c.id,
        reference: formatCaseReference(c.caseNumber),
        status: c.status,
        stage: STAGE_OF[c.status] as BookingStage,
        applicantName: c.applicant?.fullName ?? '',
        amountCentavos: c.amountCentavos,
        tenorMonths: c.tenorMonths,
        preparedBy: prep?.maker ? { id: prep.maker.id, displayName: prep.maker.displayName } : null,
        updatedAt: c.updatedAt.toISOString(),
      });
    }
    return items;
  }
}
