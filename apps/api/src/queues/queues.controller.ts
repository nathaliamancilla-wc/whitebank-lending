import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/auth/roles.decorator';
import type { QueueResponse } from './queue.response';

/**
 * One queue per role (work-queues spec). Each is closed to the other roles by
 * the global RolesGuard. Empty until later slices create cases.
 */
@ApiTags('queues')
@Controller('queues')
export class QueuesController {
  @Get('referrals')
  @Roles('LOAN_OFFICER')
  referrals(): QueueResponse {
    return { items: [], count: 0 };
  }

  @Get('approvals')
  @Roles('APPROVER')
  approvals(): QueueResponse {
    return { items: [], count: 0 };
  }

  @Get('bookings')
  @Roles('LOAN_OPERATIONS')
  bookings(): QueueResponse {
    return { items: [], count: 0 };
  }
}
