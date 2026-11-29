import { Body, Controller, Get, HttpCode, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JsonOnlyGuard } from '../common/auth/json-only.guard';
import { Roles } from '../common/auth/roles.decorator';
import type { RequestWithId } from '../common/request-id.middleware';
import type { CaseListItemView, CaseView } from './case.view';
import { caseIdPipe } from './case-id.pipe';
import { CasesService, traceOf } from './cases.service';
import { CreateCaseDto } from './dto/create-case.dto';
import { IdempotencyKey } from './idempotency-key.pipe';


@ApiTags('cases')
@Controller('cases')
export class CasesController {
  constructor(private readonly cases: CasesService) {}

  /**
   * Submit an application (loan officers only). JSON only. 201 with the new
   * SUBMITTED case, or 200 with the original case when the same
   * Idempotency-Key and body are sent again (A-20).
   */
  @Post()
  @Roles('LOAN_OFFICER')
  @UseGuards(JsonOnlyGuard)
  async create(
    @Body() body: CreateCaseDto,
    @IdempotencyKey() idempotencyKey: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CaseView> {
    const { created, view } = await this.cases.create(body, idempotencyKey, actor, req.requestId as string);
    res.status(created ? 201 : 200);
    return view;
  }

  /** The signed-in officer's own applications, or every case for the testing account (A-68); newest first. */
  @Get()
  @Roles('LOAN_OFFICER', 'TEST_ADMIN')
  async listOwn(@CurrentUser() actor: AuthenticatedUser): Promise<{ items: CaseListItemView[]; count: number }> {
    const items = await this.cases.listOwn(actor);
    return { items, count: items.length };
  }

  /** One case with its history. Every role may ask; the service decides per case and answers 404 if not visible. */
  @Get(':id')
  @Roles('LOAN_OFFICER', 'APPROVER', 'LOAN_OPERATIONS', 'TEST_ADMIN')
  getOne(@Param('id', caseIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.cases.getVisible(id, actor, this.trace(req));
  }

  /** Run the decision on a case still in SUBMITTED (A-24). Creating officer only; 409 once decided. */
  @Post(':id/decision')
  @Roles('LOAN_OFFICER')
  @HttpCode(200)
  runDecision(@Param('id', caseIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.cases.runDecision(id, actor, this.trace(req));
  }

  /** Decide an outage referral again (X3, A-79). Creating officer only; 409 unless eligible. */
  @Post(':id/decision/rerun')
  @Roles('LOAN_OFFICER')
  @HttpCode(200)
  redecide(@Param('id', caseIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.cases.redecide(id, actor, this.trace(req));
  }

  private trace(req: RequestWithId) {
    return traceOf(req);
  }
}
