import { Body, Controller, Get, HttpCode, Inject, Post, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JsonOnlyGuard } from '../common/auth/json-only.guard';
import { SESSION_REQUIRED_DETAIL } from '../common/auth/messages';
import { Public } from '../common/auth/public.decorator';
import { Roles } from '../common/auth/roles.decorator';
import { signInThrottleTracker } from '../common/auth/throttle-trackers';
import type { StaffUserView } from '../users/staff-user.view';
import { toStaffUserView } from '../users/to-staff-user-view';
import { UsersService } from '../users/users.service';
import { AUTH_CONFIG, type AuthConfig, SESSION_COOKIE } from './auth.config';
import { AuthService } from './auth.service';
import { SignInDto } from './dto/sign-in.dto';
import { newSessionCookieOptions, sessionCookieOptions } from './session-cookie';
import { SessionService } from './session.service';

export const WRONG_CREDENTIALS_DETAIL = 'Username or password is incorrect.';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly users: UsersService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  /**
   * Public. JSON only (415 otherwise, before validation). At most 5 attempts per
   * minute per normalized username (A-14); the limit is checked before the password.
   */
  @Post('sign-in')
  @Public()
  @UseGuards(JsonOnlyGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000, getTracker: signInThrottleTracker } })
  @HttpCode(200)
  async signIn(@Body() body: SignInDto, @Res({ passthrough: true }) res: Response): Promise<StaffUserView> {
    const user = await this.auth.verifyCredentials(body.username, body.password);
    if (!user) throw new UnauthorizedException(WRONG_CREDENTIALS_DETAIL);
    res.cookie(SESSION_COOKIE, this.sessions.issue(user), newSessionCookieOptions(this.config));
    return toStaffUserView(user);
  }

  /** The signed-in user's identity, authority and landing queue, read fresh from the database. */
  @Get('me')
  @Roles('LOAN_OFFICER', 'APPROVER', 'LOAN_OPERATIONS', 'TEST_ADMIN')
  async me(@CurrentUser() actor: AuthenticatedUser): Promise<StaffUserView> {
    const user = await this.users.findById(actor.id);
    if (!user) throw new UnauthorizedException(SESSION_REQUIRED_DETAIL);
    return toStaffUserView(user);
  }

  /**
   * Public, so it works with an expired cookie; it only clears the cookie.
   * JSON only (the console sends `{}`), so a cross-site form cannot sign anyone out.
   * Never rate limited (A-17).
   */
  @Post('sign-out')
  @Public()
  @SkipThrottle()
  @UseGuards(JsonOnlyGuard)
  @HttpCode(204)
  signOut(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(this.config));
  }
}
