import { LANDING_QUEUE } from './staff-role';
import type { StaffUser } from './staff-user.entity';
import type { StaffUserView } from './staff-user.view';

/** The only way a staff user leaves the API: an explicit allow-list, so the hash never does. */
export function toStaffUserView(user: StaffUser): StaffUserView {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    authorityCentavos: user.authorityCentavos,
    allowedGrades: user.allowedGrades,
    landingQueue: LANDING_QUEUE[user.role],
  };
}
