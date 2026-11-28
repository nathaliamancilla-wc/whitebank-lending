import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SESSION_COOKIE } from '../../auth/auth.config';
import { SessionService } from '../../auth/session.service';
import { UsersService } from '../../users/users.service';
import type { AuthenticatedRequest } from './authenticated-user';
import { SESSION_REQUIRED_DETAIL } from './messages';
import { IS_PUBLIC_KEY } from './public.decorator';

/**
 * Global guard 2 of 3 (design D5). Every route needs a valid session unless it
 * is marked @Public(). The user is re-read from the database on every request,
 * so a removed user is refused at once and the role attached is the stored
 * one, never the token's `role` claim.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const claims = await this.sessions.verify(req.cookies?.[SESSION_COOKIE]);
    if (!claims) throw new UnauthorizedException(SESSION_REQUIRED_DETAIL);

    const user = await this.users.findById(claims.sub);
    if (!user) throw new UnauthorizedException(SESSION_REQUIRED_DETAIL);

    req.user = { id: user.id, role: user.role, authorityCentavos: user.authorityCentavos };
    return true;
  }
}
