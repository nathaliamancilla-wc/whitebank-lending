import { Controller, Get, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { fieldErrors } from '../common/field-error';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/auth/roles.decorator';
import { AUDIT_LOG_QUERY_KEYS, AuditLogQuery } from './audit-log.query';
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
  list(@Query() query: AuditLogQuery, @Req() req: Request): Promise<AuditLogResponse> {
    // Whitelisting cannot see own keys named like Object.prototype members (`constructor`, `__proto__`,
    // `toString`): refuse every key the DTO does not declare, as for any undeclared field (P4).
    const unknown = Object.keys(req.query ?? {}).filter((k) => !AUDIT_LOG_QUERY_KEYS.has(k));
    if (unknown.length > 0) throw fieldErrors(unknown.map((field) => ({ field, message: `property ${field} should not exist` })));
    return this.audit.page(query);
  }
}
