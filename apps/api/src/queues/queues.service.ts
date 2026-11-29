import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { type DataSource, In } from 'typeorm';
import { latestPreparation } from '../cases/case-booking.view';
import type { CaseStatus } from '../cases/case-status';
import { formatCaseReference } from '../cases/case.view';
import { LoanCase } from '../cases/loan-case.entity';
import { DecisionRecord } from '../decision/decision-record.entity';
import { REASON_LABELS } from '../decision/reason-codes';
import { OfferAcceptance } from '../offers/offer-acceptance.entity';
import { approvalBlock } from '../referrals/approval-rule';
import { OVERRIDE_REASON_LABELS } from '../referrals/override-reasons';
import { Recommendation } from '../referrals/recommendation.entity';
import { StaffUser } from '../users/staff-user.entity';
import type { ApprovalQueueItem, BookingQueueItem, BookingStage, ReferralQueueItem } from './queue.response';

const STAGE_OF: Partial<Record<CaseStatus, BookingStage>> = {
  SIGNED: 'READY_TO_PREPARE',
  PENDING_BOOKING_CHECK: 'AWAITING_CHECK',
  // Booked without a disbursement: only after a crash between the two steps of one approval (A-55).
  BOOKED: 'EXCEPTION',
  BOOKING_FAILED: 'EXCEPTION',
  DISBURSEMENT_FAILED: 'EXCEPTION',
};

@Injectable()
export class QueuesService {
  private readonly logger = new Logger(QueuesService.name);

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
      const decision = await this.ds.getRepository(DecisionRecord).findOne({ where: { caseId: c.id }, order: { decidedAt: 'DESC', id: 'DESC' } });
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
   * Every case awaiting approval, oldest recommendation first (A-48, A-56),
   * flagged for the signed-in approver with the same rule the API enforces
   * (add-referral-approval design D4, D9). Authority and grades are read from
   * the database.
   */
  async approvals(approverId: string): Promise<ApprovalQueueItem[]> {
    const approver = await this.ds.getRepository(StaffUser).findOneByOrFail({ id: approverId });
    const cases = await this.ds.getRepository(LoanCase).find({ where: { status: 'PENDING_APPROVAL' }, relations: { applicant: true } });
    const rows: { item: ApprovalQueueItem; caseNumber: string }[] = [];
    for (const c of cases) {
      const rec = await this.ds.getRepository(Recommendation).findOne({ where: { caseId: c.id }, relations: { recommender: true } });
      if (!rec || !rec.recommender) {
        // Cannot happen through the API: every pending case has a recommendation. Left out, but never silently (IDs only).
        this.logger.warn(`approvals queue skipped case=${c.id}: pending approval without a recommendation`);
        continue;
      }
      const decision = await this.ds.getRepository(DecisionRecord).findOne({ where: { caseId: c.id }, order: { decidedAt: 'DESC', id: 'DESC' } });
      const block = approvalBlock(approver, rec, decision?.grade ?? null);
      rows.push({
        caseNumber: c.caseNumber,
        item: {
          id: c.id,
          reference: formatCaseReference(c.caseNumber),
          applicantName: c.applicant?.fullName ?? '',
          requested: { amountCentavos: c.amountCentavos, tenorMonths: c.tenorMonths },
          recommendation: {
            kind: rec.kind,
            amountCentavos: rec.amountCentavos,
            tenorMonths: rec.tenorMonths,
            overrideReason: rec.overrideReason ? { code: rec.overrideReason, label: OVERRIDE_REASON_LABELS[rec.overrideReason] } : null,
            recommendedBy: { id: rec.recommender.id, displayName: rec.recommender.displayName },
            recommendedAt: rec.recommendedAt.toISOString(),
          },
          score: decision?.score ?? null,
          grade: decision?.grade ?? null,
          approvable: block === null,
          notApprovableReason: block,
        },
      });
    }
    rows.sort((a, b) => a.item.recommendation.recommendedAt.localeCompare(b.item.recommendation.recommendedAt) || Number(a.caseNumber) - Number(b.caseNumber));
    return rows.map((r) => r.item);
  }

  /**
   * Cases loan operations act on (A-40, A-55): Signed (ready to prepare),
   * Pending booking check (awaiting a checker, with the maker) and the
   * exceptions Booked without a disbursement, Booking failed and Disbursement
   * failed. Newest change first. Amount and tenor are the signed offer's
   * (A-56), which every listed status has.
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
      const signed = await this.ds.getRepository(OfferAcceptance).findOne({ where: { caseId: c.id } });
      items.push({
        id: c.id,
        reference: formatCaseReference(c.caseNumber),
        status: c.status,
        stage: STAGE_OF[c.status] as BookingStage,
        applicantName: c.applicant?.fullName ?? '',
        amountCentavos: signed?.amountCentavos ?? c.amountCentavos,
        tenorMonths: signed?.tenorMonths ?? c.tenorMonths,
        preparedBy: prep?.maker ? { id: prep.maker.id, displayName: prep.maker.displayName } : null,
        updatedAt: c.updatedAt.toISOString(),
      });
    }
    return items;
  }
}
