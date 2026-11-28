import { BadRequestException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/**
 * Deepest nesting of objects and arrays a JSON body may have (design D11).
 * The top-level object or array is level 1. Matches body-parser's own form
 * parser default (`depth: 32`).
 */
export const MAX_BODY_DEPTH = 32;

export const BODY_TOO_DEEP_DETAIL = 'The request body is nested too deeply.';

/**
 * True when `value` nests objects or arrays more than `max` levels deep.
 * Walks with an explicit stack, never recursion, so no body can overflow it,
 * and stops as soon as the limit is passed.
 */
export function exceedsDepth(value: unknown, max: number): boolean {
  const stack: [unknown, number][] = [[value, 1]];
  while (stack.length > 0) {
    const [current, depth] = stack.pop() as [unknown, number];
    if (current === null || typeof current !== 'object') continue;
    if (depth > max) return true;
    for (const child of Object.values(current)) {
      if (child !== null && typeof child === 'object') stack.push([child, depth + 1]);
    }
  }
  return false;
}

/**
 * Express middleware registered after the body parsers (see configureApp).
 * A parsed JSON body nested too deeply would overflow class-transformer's
 * recursion in the ValidationPipe (a 500 with a logged stack trace), so it is
 * refused here with a fixed 400 before any guard or validation runs.
 * Form bodies are left to the form parser's own depth limit.
 */
export function rejectDeepBodies(req: Request, _res: Response, next: NextFunction): void {
  const body: unknown = req.body;
  if (req.is('application/json') && body !== null && typeof body === 'object' && exceedsDepth(body, MAX_BODY_DEPTH)) {
    next(new BadRequestException(BODY_TOO_DEEP_DETAIL));
    return;
  }
  next();
}
