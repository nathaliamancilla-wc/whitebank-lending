import { SetMetadata } from '@nestjs/common';
import type { StaffRole } from '../../users/staff-role';

export const ROLES_KEY = 'auth:roles';

/** Declares which roles may call a protected route. A route without it refuses everyone (ADR-002 R4). */
export const Roles = (...roles: StaffRole[]): MethodDecorator & ClassDecorator => SetMetadata(ROLES_KEY, roles);
