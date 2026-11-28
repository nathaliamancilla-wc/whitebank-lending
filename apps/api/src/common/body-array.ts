import { BadRequestException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const ARRAY_BODY_DETAIL = 'The request body must be a JSON object.';

/**
 * Express middleware registered after the depth, null-character and reserved
 * name checks, so their answers win when they also apply (add-referral-approval
 * design D15). body-parser's strict mode only lets objects and arrays through;
 * no route takes an array, and the ValidationPipe validates an array's
 * elements instead of refusing it, so `[]` slipped past `EmptyBodyDto`.
 */
export function rejectArrayBodies(req: Request, _res: Response, next: NextFunction): void {
  if (req.is('application/json') && Array.isArray(req.body)) {
    next(new BadRequestException(ARRAY_BODY_DETAIL));
    return;
  }
  next();
}
