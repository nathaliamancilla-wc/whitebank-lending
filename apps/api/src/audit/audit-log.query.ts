import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';

/**
 * The audit log's optional filters (audit-log spec; add-audit-log-and-alerts
 * D3). Every field stays a string: the global ValidationPipe transforms but
 * does not convert query values. The patterns cap every number below
 * PostgreSQL's BIGINT maximum, so no value can reach the database out of
 * range (P4); an undeclared parameter is refused by `forbidNonWhitelisted`.
 */
export class AuditLogQuery {
  @ApiPropertyOptional({ example: 'PL-000005' })
  @IsOptional()
  @Matches(/^PL-\d{6,18}$/, { message: 'Case reference must look like PL-000005.' })
  caseReference?: string;

  @ApiPropertyOptional({ example: 'rina.aquino', description: 'A staff username' })
  @IsOptional()
  @Matches(/^[a-z]{1,31}\.[a-z]{1,32}$/, { message: 'User must be a username such as rina.aquino.' })
  actor?: string;

  @ApiPropertyOptional({ example: 'REFERRAL_APPROVED' })
  @IsOptional()
  @Matches(/^[A-Z_]{1,64}$/, { message: 'Action must be an action code such as REFERRAL_APPROVED.' })
  action?: string;

  @ApiPropertyOptional({ description: 'Only entries older than this entry ID (from nextBefore)' })
  @IsOptional()
  @Matches(/^[1-9]\d{0,17}$/, { message: 'Before must be an entry ID from nextBefore.' })
  before?: string;

  @ApiPropertyOptional({ description: '1 to 100, default 50' })
  @IsOptional()
  @Matches(/^(100|[1-9]\d?)$/, { message: 'Limit must be a whole number from 1 to 100.' })
  limit?: string;
}

/** Every query key the audit log accepts; any other key is refused (see the controller). */
export const AUDIT_LOG_QUERY_KEYS: ReadonlySet<string> = new Set(['caseReference', 'actor', 'action', 'before', 'limit']);

