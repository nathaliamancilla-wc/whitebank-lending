import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { StaffUser } from '../users/staff-user.entity';
import type { ChecklistItem } from './checklist';

/** A maker's prepared booking with the checklist as the API computed it (add-booking design D2, D9). Append-only. */
@Entity({ name: 'booking_preparation' })
export class BookingPreparation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'case_id', type: 'uuid', update: false })
  caseId: string;

  @Column({ name: 'prepared_by', type: 'uuid', update: false })
  preparedBy: string;

  @ManyToOne(() => StaffUser)
  @JoinColumn({ name: 'prepared_by' })
  maker?: StaffUser;

  @Column({ type: 'jsonb', update: false })
  checklist: ChecklistItem[];

  @Column({ name: 'request_id', type: 'varchar', length: 64, update: false })
  requestId: string;

  @Column({ name: 'prepared_at', type: 'timestamptz', insert: false, update: false })
  preparedAt: Date;
}
