import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { StaffUser } from '../users/staff-user.entity';

export const BOOKING_CHECK_OUTCOMES = ['APPROVED', 'REJECTED'] as const;
export type BookingCheckOutcome = (typeof BOOKING_CHECK_OUTCOMES)[number];

/**
 * A checker's decision on one preparation (add-booking design D2). Append-only.
 * The database refuses a checker who is the maker and a copy of case or maker
 * that differs from the preparation's (composite foreign key).
 */
@Entity({ name: 'booking_check' })
export class BookingCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'preparation_id', type: 'uuid', update: false })
  preparationId: string;

  @Column({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({ name: 'prepared_by', type: 'uuid', update: false })
  preparedBy: string;

  @Column({ name: 'checked_by', type: 'uuid', update: false })
  checkedBy: string;

  @ManyToOne(() => StaffUser)
  @JoinColumn({ name: 'checked_by' })
  checker?: StaffUser;

  @Column({ type: 'enum', enum: BOOKING_CHECK_OUTCOMES, enumName: 'booking_check_outcome', update: false })
  outcome: BookingCheckOutcome;

  @Column({ type: 'text', nullable: true, update: false })
  reason: string | null;

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({ name: 'checked_at', type: 'timestamptz', insert: false, update: false })
  checkedAt: Date;
}
