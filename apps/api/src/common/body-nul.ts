import { BadRequestException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const NUL_IN_BODY_DETAIL = 'The request body must not contain null characters.';

const NUL = '\u0000';

/**
 * True when any string value or field name in `value` contains the null
 * character (U+0000), at any depth. Walks with an explicit stack, never
 * recursion, and stops at the first one found (design D12).
 */
export function containsNul(value: unknown): boolean {
  const stack: unknown[] = [value];
  while (stack.length > 0) {
    const current = stack.pop();
    if (typeof current === 'string') {
      if (current.includes(NUL)) return true;
      continue;
    }
    if (current === null || typeof current !== 'object') continue;
    for (const [key, child] of Object.entries(current)) {
      if (key.includes(NUL)) return true;
      if (typeof child === 'string' || (child !== null && typeof child === 'object')) stack.push(child);
    }
  }
  return false;
}

/**
 * Express middleware registered after the depth check (see configureApp).
 * PostgreSQL text cannot hold U+0000, so a body carrying it would fail in the
 * database (a 500 with a logged stack trace). It is refused here with a fixed
 * 400 before any guard or validation runs. Form bodies are not checked: no
 * endpoint accepts them.
 */
export function rejectNulInBodies(req: Request, _res: Response, next: NextFunction): void {
  const body: unknown = req.body;
  if (req.is('application/json') && body !== null && typeof body === 'object' && containsNul(body)) {
    next(new BadRequestException(NUL_IN_BODY_DETAIL));
    return;
  }
  next();
}
