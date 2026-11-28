import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import { Applicant } from './applicant.entity';
import type { ApplicantView } from './applicant.view';

@Injectable()
export class ApplicantsService {
  constructor(@InjectRepository(Applicant) private readonly applicants: Repository<Applicant>) {}

  /** Every seeded applicant, by name. */
  async list(): Promise<ApplicantView[]> {
    const rows = await this.applicants.find({ order: { fullName: 'ASC' } });
    return rows.map((a) => ({ id: a.id, fullName: a.fullName, birthDate: a.birthDate }));
  }

  /** Whether `id` is a seeded applicant. Pass a manager to check inside a transaction. */
  async exists(id: string, manager?: EntityManager): Promise<boolean> {
    const repo = manager ? manager.getRepository(Applicant) : this.applicants;
    return repo.exists({ where: { id } });
  }
}
