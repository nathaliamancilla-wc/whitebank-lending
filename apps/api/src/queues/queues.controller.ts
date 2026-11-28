import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/auth/roles.decorator';
import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/auth/current-user.decorator';
import type { BookingQueueItem, QueueResponse, ReferralQueueItem } from './queue.response';
import { QueuesService } from './queues.service';

/**
 * One queue per role (work-queues spec). Each is closed to the other roles by
 * the global RolesGuard. The approvals queue stays empty until the referral-approval change.
 */
@ApiTags('queues')
@Controller('queues')
export class QueuesController {
  constructor(private readonly queues: QueuesService) {}

  @Get('referrals')
  @Roles('LOAN_OFFICER')
  async referrals(@CurrentUser() actor: AuthenticatedUser): Promise<QueueResponse<ReferralQueueItem>> {
    const items = await this.queues.referrals(actor.id);
    return { items, count: items.length };
  }

  @Get('approvals')
  @Roles('APPROVER')
  approvals(): QueueResponse {
    return { items: [], count: 0 };
  }

  @Get('bookings')
  @Roles('LOAN_OPERATIONS')
  async bookings(): Promise<QueueResponse<BookingQueueItem>> {
    const items = await this.queues.bookings();
    return { items, count: items.length };
  }
}
