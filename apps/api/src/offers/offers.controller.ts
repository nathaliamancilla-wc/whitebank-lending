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
import { OffersService } from './offers.service';

/**
 * "Simulated borrower action" (A-01, A-42): the creating loan officer records
 * that the borrower accepted and e-signed the offer, or declined it. JSON only,
 * empty body; the actor is the session user (non-negotiable 4).
 */
@ApiTags('offers')
@Controller('cases')
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Post(':id/offer/acceptance')
  @Roles('LOAN_OFFICER')
  @UseGuards(JsonOnlyGuard)
  @HttpCode(200)
  accept(@Param('id', caseIdPipe) id: string, @Body() _body: EmptyBodyDto, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.offers.accept(id, actor, traceOf(req));
  }

  @Post(':id/offer/decline')
  @Roles('LOAN_OFFICER')
  @UseGuards(JsonOnlyGuard)
  @HttpCode(200)
  decline(@Param('id', caseIdPipe) id: string, @Body() _body: EmptyBodyDto, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.offers.decline(id, actor, traceOf(req));
  }
}
