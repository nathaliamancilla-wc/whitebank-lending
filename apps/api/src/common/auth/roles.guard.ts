import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { StaffRole } from '../../users/staff-role';
import type { AuthenticatedRequest } from './authenticated-user';
import { ROLE_NOT_ALLOWED_DETAIL } from './messages';
import { IS_PUBLIC_KEY } from './public.decorator';
import { ROLES_KEY } from './roles.decorator';

/**
 * Global guard 3 of 3 (design D5). Deny by default: a protected route with no
 * @Roles() refuses everyone, and a role not listed is refused with 403.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const roles = this.reflector.getAllAndOverride<StaffRole[] | undefined>(ROLES_KEY, targets);
    const role = context.switchToHttp().getRequest<AuthenticatedRequest>().user?.role;
    if (!roles || roles.length === 0 || !role || !roles.includes(role)) {
      throw new ForbiddenException(ROLE_NOT_ALLOWED_DETAIL);
    }
    return true;
  }
}
