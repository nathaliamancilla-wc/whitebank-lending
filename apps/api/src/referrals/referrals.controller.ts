import { Body, Controller, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { caseIdPipe } from '../cases/case-id.pipe';
import type { CaseView } from '../cases/case.view';
import { traceOf } from '../cases/cases.service';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JsonOnlyGuard } from '../common/auth/json-only.guard';
import { Roles } from '../common/auth/roles.decorator';
import { EmptyBodyDto } from '../common/empty-body.dto';
import type { RequestWithId } from '../common/request-id.middleware';
import { DeclineReferralDto, RecommendationDto } from './referrals.dto';
import { ReferralsService } from './referrals.service';

/**
 * Referral review (referral-approval spec). The loan officer recommends; an
 * approver approves or declines (R2: any other role gets 403 from the global
 * RolesGuard). JSON only; the actor is the session user (non-negotiable 4).
 */
@ApiTags('referrals')
@Controller('cases')
@UseGuards(JsonOnlyGuard)
export class ReferralsController {
  constructor(private readonly referrals: ReferralsService) {}

  @Post(':id/referral/recommendation')
  @Roles('LOAN_OFFICER')
  @HttpCode(200)
  recommend(
    @Param('id', caseIdPipe) id: string,
    @Body() body: RecommendationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<CaseView> {
    return this.referrals.recommend(id, body, actor, traceOf(req));
  }

  @Post(':id/referral/approval')
  @Roles('APPROVER')
  @HttpCode(200)
  approve(
    @Param('id', caseIdPipe) id: string,
    @Body() _body: EmptyBodyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<CaseView> {
    return this.referrals.approve(id, actor, traceOf(req));
  }

  @Post(':id/referral/decline')
  @Roles('APPROVER')
  @HttpCode(200)
  decline(
    @Param('id', caseIdPipe) id: string,
    @Body() body: DeclineReferralDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<CaseView> {
    return this.referrals.decline(id, { reasonCode: body.reasonCode, reason: body.reason }, actor, traceOf(req));
  }
}
