import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { StaffUser } from './staff-user.entity';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class UsersService {
  constructor(@InjectRepository(StaffUser) private readonly users: Repository<StaffUser>) {}

  findById(id: string): Promise<StaffUser | null> {
    if (!UUID.test(id)) return Promise.resolve(null);
    return this.users.findOneBy({ id });
  }

  /** Expects an already-normalized (trimmed, lower-case) username. */
  findByUsername(username: string): Promise<StaffUser | null> {
    return this.users.findOneBy({ username });
  }
}
