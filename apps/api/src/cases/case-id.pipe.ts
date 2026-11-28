import { ParseUUIDPipe } from '@nestjs/common';
import { fieldError } from '../common/field-error';

/**
 * Case IDs in routes must be UUIDs (case-lifecycle spec): anything else,
 * including an encoded null character, gets 400 naming `id` before any
 * database query. Shared by every controller with a `cases/:id` route.
 */
export const caseIdPipe = new ParseUUIDPipe({ exceptionFactory: () => fieldError('id', 'The case ID must be a UUID.') });
