import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/** A seeded synthetic applicant (docs/domain.md §4). Schema owned by the CreateApplicantAndCase migration. */
@Entity({ name: 'applicant' })
export class Applicant {
  /** Fixed UUIDs from the seed, so slice 3's simulator fixtures can key on them. */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'full_name', type: 'varchar', length: 128 })
  fullName: string;

  /** `YYYY-MM-DD` (pg returns DATE as a string, with no time zone shift). */
  @Column({ name: 'birth_date', type: 'date' })
  birthDate: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
