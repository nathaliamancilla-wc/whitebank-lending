import { BadRequestException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const RESERVED_KEY_DETAIL = 'The request body contains a field name that is not allowed.';

const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * True when any object in `value` has an own field named `__proto__`,
 * `constructor` or `prototype`, at any depth. `JSON.parse` creates `__proto__`
 * as an own property, so `Object.keys` sees it. Walks with an explicit stack,
 * never recursion (add-credit-decision design D9).
 */
export function containsReservedKey(value: unknown): boolean {
  const stack: unknown[] = [value];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === null || typeof current !== 'object') continue;
    for (const key of Object.keys(current)) {
      if (RESERVED.has(key)) return true;
      const child = (current as Record<string, unknown>)[key];
      if (child !== null && typeof child === 'object') stack.push(child);
    }
  }
  return false;
}

/**
 * Express middleware registered after the NUL check, so the depth and NUL
 * answers win when they also apply. Refuses reserved field names with a fixed
 * 400 before any guard or validation runs, since the global ValidationPipe's
 * undeclared-field check does not see them.
 */
export function rejectReservedKeys(req: Request, _res: Response, next: NextFunction): void {
  const body: unknown = req.body;
  if (req.is('application/json') && body !== null && typeof body === 'object' && containsReservedKey(body)) {
    next(new BadRequestException(RESERVED_KEY_DETAIL));
    return;
  }
  next();
}
