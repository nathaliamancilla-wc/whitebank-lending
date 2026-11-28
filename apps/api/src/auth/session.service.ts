import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { StaffRole } from '../users/staff-role';
import { AUTH_CONFIG, type AuthConfig, SESSION_TTL_SECONDS } from './auth.config';

/** What a session token carries. Authority is never in the token; it is re-read from the database. */
export interface SessionClaims {
  sub: string;
  role: StaffRole;
  iat: number;
  exp: number;
}

/**
 * Issues and verifies session tokens (design D4): HS256-signed JWTs that
 * expire SESSION_TTL_SECONDS after issue. Verification is pinned to HS256, so
 * a token signed with another algorithm (or "none") is refused.
 */
@Injectable()
export class SessionService {
  private readonly jwt: JwtService;

  constructor(@Inject(AUTH_CONFIG) config: AuthConfig) {
    this.jwt = new JwtService({
      secret: config.sessionSecret,
      signOptions: { algorithm: 'HS256', expiresIn: SESSION_TTL_SECONDS },
      verifyOptions: { algorithms: ['HS256'] },
    });
  }

  issue(user: { id: string; role: StaffRole }): string {
    return this.jwt.sign({ sub: user.id, role: user.role });
  }

  /**
   * Returns the claims of a valid, unexpired token, or null for anything else.
   * Never throws. A token without a numeric `exp` is refused: jsonwebtoken skips
   * the expiry check when `exp` is absent (design D8 of add-loan-application).
   */
  async verify(token: unknown): Promise<SessionClaims | null> {
    if (typeof token !== 'string' || token.length === 0) return null;
    try {
      const claims = await this.jwt.verifyAsync<SessionClaims>(token, { algorithms: ['HS256'] });
      return typeof claims.sub === 'string' && typeof claims.exp === 'number' ? claims : null;
    } catch {
      return null;
    }
  }
}
