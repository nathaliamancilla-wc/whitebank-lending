import { Injectable } from '@nestjs/common';
import { compare } from 'bcryptjs';
import type { StaffUser } from '../users/staff-user.entity';
import { UsersService } from '../users/users.service';
import { normalizeUsername } from './normalize-username';

/**
 * A fixed cost-12 bcrypt hash of a random throwaway value. Compared against
 * when the username does not exist, so an unknown username takes as long as
 * a wrong password and response time does not reveal which accounts exist (design D3).
 */
const DUMMY_HASH = '$2b$12$u8iYBOrecUUFaXFLuVbii.Sx9OTDIGBB9dCCVBpVSxMw9TxxWP/5u';

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersService) {}

  /** The matching user, or null for a wrong username or password (callers must not tell them apart). */
  async verifyCredentials(username: string, password: string): Promise<StaffUser | null> {
    const user = await this.users.findByUsername(normalizeUsername(username));
    // Always the async compare, never compareSync, so a hash never blocks other requests.
    const matches = await compare(password, user?.passwordHash ?? DUMMY_HASH);
    return user && matches ? user : null;
  }
}
