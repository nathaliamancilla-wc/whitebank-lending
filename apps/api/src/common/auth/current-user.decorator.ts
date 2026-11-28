import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { AuthenticatedRequest, AuthenticatedUser } from './authenticated-user';
import { SESSION_REQUIRED_DETAIL } from './messages';

/**
 * The only way a handler gets the acting user: from the verified session,
 * never from the body, query string or headers (AGENTS.md non-negotiable 4).
 */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
  const user = ctx.switchToHttp().getRequest<AuthenticatedRequest>().user;
  if (!user) throw new UnauthorizedException(SESSION_REQUIRED_DETAIL);
  return user;
});
