import { BadRequestException, PayloadTooLargeException, UnsupportedMediaTypeException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const BODY_TOO_LARGE_DETAIL = 'The request body is too large.';
export const BODY_ENCODING_DETAIL = "The request body's character set or content encoding is not supported.";
export const BODY_UNREADABLE_DETAIL = 'The request body could not be read. Send valid JSON.';

/**
 * Turns an Express body-parser failure into an HttpException with a fixed
 * detail (design D10). Body-parser errors are `http-errors` with `expose: true`
 * and a 4xx `status`; their message can quote the body, so it is never reused.
 * Anything else (including 5xx server faults) is returned unchanged.
 */
export function toBodyReadException(err: unknown): unknown {
  if (!(err instanceof Error)) return err;
  const { status, expose } = err as { status?: unknown; expose?: unknown };
  if (expose !== true || typeof status !== 'number' || status < 400 || status > 499) return err;

  if (status === 413) return new PayloadTooLargeException(BODY_TOO_LARGE_DETAIL);
  if (status === 415) return new UnsupportedMediaTypeException(BODY_ENCODING_DETAIL);
  return new BadRequestException(BODY_UNREADABLE_DETAIL);
}

/** Express error middleware registered right after the body parsers (see configureApp). */
export function bodyReadErrors(err: unknown, _req: Request, _res: Response, next: NextFunction): void {
  next(toBodyReadException(err));
}
