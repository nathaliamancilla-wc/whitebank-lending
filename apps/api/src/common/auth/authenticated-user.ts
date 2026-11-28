import type { StaffRole } from '../../users/staff-role';
import type { RequestWithId } from '../request-id.middleware';

/** The acting user, attached by SessionGuard from the database (never from the request). */
export interface AuthenticatedUser {
  id: string;
  role: StaffRole;
  authorityCentavos: number | null;
}

export type AuthenticatedRequest = RequestWithId & {
  user?: AuthenticatedUser;
  cookies?: Record<string, unknown>;
};
