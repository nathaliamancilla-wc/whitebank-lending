import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/auth/roles.decorator';
import type { ApplicantView } from './applicant.view';
import { ApplicantsService } from './applicants.service';

/** The seeded synthetic applicants a loan officer can apply for (A-18). */
@ApiTags('applicants')
@Controller('applicants')
export class ApplicantsController {
  constructor(private readonly applicants: ApplicantsService) {}

  @Get()
  @Roles('LOAN_OFFICER')
  async list(): Promise<{ items: ApplicantView[]; count: number }> {
    const items = await this.applicants.list();
    return { items, count: items.length };
  }
}
