import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/auth/roles.decorator';
import { AuditLogQuery } from './audit-log.query';
import type { AuditLogResponse } from './audit-log.response';
import { AuditLogService } from './audit-log.service';

/**
 * The audit log (audit-log spec): the testing account only (A-65). Every staff
 * role gets 403 and a request without a session 401 from the global guards
 * (non-negotiable 2). Read-only: there is no route that writes.
 */
@ApiTags('audit')
@Controller('audit-log')
export class AuditController {
  constructor(private readonly audit: AuditLogService) {}

  @Get()
  @Roles('TEST_ADMIN')
  list(@Query() query: AuditLogQuery): Promise<AuditLogResponse> {
    return this.audit.page(query);
  }
}
