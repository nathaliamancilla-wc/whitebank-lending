import { createParamDecorator, type ExecutionContext, Injectable, type PipeTransform } from '@nestjs/common';
import type { Request } from 'express';
import { fieldError } from '../common/field-error';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const IDEMPOTENCY_KEY_MESSAGE = 'Send an Idempotency-Key header of 8 to 64 letters, digits or hyphens.';
const SAFE_KEY = /^[A-Za-z0-9-]{8,64}$/;

/** Validates the `Idempotency-Key` header of POST /cases (A-20, design D5). Missing or malformed → 400 naming the header. */
@Injectable()
export class IdempotencyKeyPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (typeof value === 'string' && SAFE_KEY.test(value)) return value;
    throw fieldError(IDEMPOTENCY_KEY_HEADER, IDEMPOTENCY_KEY_MESSAGE);
  }
}

/**
 * Handler parameter: the request's validated `Idempotency-Key` header. Nest's
 * `@Headers()` does not run parameter pipes, so the check runs here.
 */
export const IdempotencyKey = createParamDecorator((_data: unknown, ctx: ExecutionContext): string =>
  new IdempotencyKeyPipe().transform(ctx.switchToHttp().getRequest<Request>().headers['idempotency-key']),
);
