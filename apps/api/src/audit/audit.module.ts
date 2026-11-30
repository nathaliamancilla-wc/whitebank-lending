import { Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditLogService } from './audit-log.service';

/** The cross-case, read-only audit log for the testing account (add-audit-log-and-alerts D3). */
@Module({ controllers: [AuditController], providers: [AuditLogService] })
export class AuditModule {}
