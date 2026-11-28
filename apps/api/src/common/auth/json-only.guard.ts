import { CanActivate, ExecutionContext, Injectable, UnsupportedMediaTypeException } from '@nestjs/common';
import type { Request } from 'express';
import { JSON_ONLY_DETAIL } from './messages';

/**
 * Route guard for sign-in, sign-out and POST /cases: only `Content-Type: application/json`
 * gets through, anything else (or none) gets 415 before validation runs. A
 * cross-site HTML form cannot send JSON, and a cross-site script cannot without
 * a CORS preflight the API never grants (design D7, risks).
 */
@Injectable()
export class JsonOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.is('application/json')) return true;
    throw new UnsupportedMediaTypeException(JSON_ONLY_DETAIL);
  }
}
