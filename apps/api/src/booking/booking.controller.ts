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
import { PrepareBookingDto, RejectBookingDto } from './booking.dto';
import { BookingService } from './booking.service';

/**
 * Maker-checker booking and its retries (loan-booking spec). Loan operations
 * only (R3: any other role gets 403 from the global RolesGuard). JSON only;
 * every action answers 200 with the case, including a recorded provider
 * failure (add-booking design D10).
 */
@ApiTags('booking')
@Controller('cases')
@UseGuards(JsonOnlyGuard)
export class BookingController {
  constructor(private readonly booking: BookingService) {}

  @Post(':id/booking')
  @Roles('LOAN_OPERATIONS')
  @HttpCode(200)
  prepare(@Param('id', caseIdPipe) id: string, @Body() _body: PrepareBookingDto, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.booking.prepare(id, actor, traceOf(req));
  }

  @Post(':id/booking/approval')
  @Roles('LOAN_OPERATIONS')
  @HttpCode(200)
  approve(@Param('id', caseIdPipe) id: string, @Body() _body: EmptyBodyDto, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.booking.approve(id, actor, traceOf(req));
  }

  @Post(':id/booking/rejection')
  @Roles('LOAN_OPERATIONS')
  @HttpCode(200)
  reject(@Param('id', caseIdPipe) id: string, @Body() body: RejectBookingDto, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.booking.reject(id, body.reason, actor, traceOf(req));
  }

  @Post(':id/booking/retry')
  @Roles('LOAN_OPERATIONS')
  @HttpCode(200)
  retryBooking(@Param('id', caseIdPipe) id: string, @Body() _body: EmptyBodyDto, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.booking.retryBooking(id, actor, traceOf(req));
  }

  @Post(':id/disbursement/retry')
  @Roles('LOAN_OPERATIONS')
  @HttpCode(200)
  retryDisbursement(@Param('id', caseIdPipe) id: string, @Body() _body: EmptyBodyDto, @CurrentUser() actor: AuthenticatedUser, @Req() req: RequestWithId): Promise<CaseView> {
    return this.booking.retryDisbursement(id, actor, traceOf(req));
  }
}
