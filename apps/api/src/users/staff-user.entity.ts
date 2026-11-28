import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { centavosTransformer } from '../database/centavos.transformer';
import { STAFF_ROLES, type StaffRole } from './staff-role';

/** A staff account. The schema is owned by the CreateStaffUser migration. */
@Entity({ name: 'staff_user' })
export class StaffUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Lower-case `first.last` (docs/domain.md §2). */
  @Column({ type: 'varchar', length: 64, unique: true })
  username: string;

  @Column({ name: 'display_name', type: 'varchar', length: 128 })
  displayName: string;

  @Column({ type: 'enum', enum: STAFF_ROLES, enumName: 'staff_role' })
  role: StaffRole;

  /** bcrypt hash. Never returned by the API. */
  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ name: 'authority_centavos', type: 'bigint', nullable: true, transformer: centavosTransformer })
  authorityCentavos: number | null;

  @Column({ name: 'allowed_grades', type: 'text', array: true, nullable: true })
  allowedGrades: string[] | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
