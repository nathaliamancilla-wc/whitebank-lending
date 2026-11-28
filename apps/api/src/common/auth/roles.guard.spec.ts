import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { STAFF_ROLES, type StaffRole } from '../../users/staff-role';
import { Public } from './public.decorator';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

/** A test-only controller; never registered in the app. */
class TestOnlyController {
  noRolesDeclared(): void {}
  @Roles('APPROVER')
  approversOnly(): void {}
  @Public()
  open(): void {}
}

function contextFor(handler: () => void, role: StaffRole | undefined): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => TestOnlyController,
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { id: 'u-1', role, authorityCentavos: null } : undefined }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  const proto = TestOnlyController.prototype;

  it('R6: route without declared roles refuses everyone', () => {
    for (const role of STAFF_ROLES) {
      let thrown: unknown;
      try {
        guard.canActivate(contextFor(proto.noRolesDeclared, role));
      } catch (e) {
        thrown = e;
      }
      expect(thrown).toBeInstanceOf(ForbiddenException);
      expect((thrown as ForbiddenException).getStatus()).toBe(403);
      expect((thrown as ForbiddenException).message).toBe('Your role does not allow this action.');
    }
  });

  it('allows a listed role and refuses the others with 403', () => {
    expect(guard.canActivate(contextFor(proto.approversOnly, 'APPROVER'))).toBe(true);
    expect(() => guard.canActivate(contextFor(proto.approversOnly, 'LOAN_OFFICER'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(contextFor(proto.approversOnly, 'LOAN_OPERATIONS'))).toThrow(ForbiddenException);
  });

  it('lets public routes through without a user', () => {
    expect(guard.canActivate(contextFor(proto.open, undefined))).toBe(true);
  });
});
