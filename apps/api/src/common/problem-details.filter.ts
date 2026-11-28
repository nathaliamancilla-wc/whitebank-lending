import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from './auth/authenticated-user';
import type { RequestWithId } from './request-id.middleware';

/** RFC 9457 problem details body, plus a request ID and optional field errors. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId?: string;
  errors?: { field: string; messages: string[] }[];
}

const TITLES: Record<number, string> = {
  400: 'Invalid request',
  401: 'Sign-in required',
  403: 'Not allowed',
  404: 'Not found',
  409: 'Conflict',
  413: 'Request too large',
  415: 'Unsupported content type',
  422: 'Business rule not met',
  429: 'Too many requests',
  500: 'Something went wrong',
  503: 'Service unavailable',
};

/** Refusals logged at warn (design D8). 415 is not: it carries no user and no security signal. */
const LOGGED_REFUSALS = new Set([401, 403, 429]);

/** The matched route pattern (e.g. `/queues/:name`), never the raw URL, whose query string could carry personal data. */
export function routePattern(req: { route?: { path?: unknown } }): string {
  return typeof req.route?.path === 'string' ? req.route.path : '(unmatched)';
}

/**
 * Turns every error into an RFC 9457 problem details response.
 * Known HTTP errors keep their message; anything unexpected becomes a generic 500
 * whose details go only to the server log, never to the client.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<AuthenticatedRequest>();
    const res = ctx.getResponse<Response>();
    const problem = this.toProblem(exception, req);
    this.log(problem, exception, req);

    res.status(problem.status).type('application/problem+json').json(problem);
  }

  /**
   * One line per 5xx (error) and per 401/403/429 (warn): request ID, method,
   * route pattern, status and user ID if known. Never bodies, cookies, headers
   * or the query string (design D8, AGENTS.md non-negotiable 13).
   */
  private log(problem: ProblemDetails, exception: unknown, req: AuthenticatedRequest): void {
    const client = req.clientRequestId ? ` client=${req.clientRequestId}` : '';
    const line = `[${problem.requestId ?? '-'}] ${req.method} ${routePattern(req)} ${problem.status} user=${req.user?.id ?? '-'}${client}`;
    if (problem.status >= 500) {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(`${line}: ${err.message}`, err.stack);
    } else if (LOGGED_REFUSALS.has(problem.status)) {
      this.logger.warn(line);
    }
  }

  toProblem(exception: unknown, req: Pick<RequestWithId, 'originalUrl' | 'requestId'>): ProblemDetails {
    const base = { instance: req.originalUrl, requestId: req.requestId };

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const { detail, errors } = this.readBody(body, exception.message);
      return {
        type: `https://whitebank.example/problems/${status}`,
        title: TITLES[status] ?? HttpStatus[status] ?? 'Error',
        status,
        detail,
        ...base,
        ...(errors ? { errors } : {}),
      };
    }

    return {
      type: 'https://whitebank.example/problems/500',
      title: TITLES[500],
      status: 500,
      detail: 'An unexpected error occurred. Quote the request ID if you report it.',
      ...base,
    };
  }

  private readBody(body: string | object, fallback: string): Pick<ProblemDetails, 'detail' | 'errors'> {
    if (typeof body === 'string') return { detail: body };
    const b = body as { message?: unknown; errors?: ProblemDetails['errors'] };
    const message = Array.isArray(b.message) ? b.message.join('; ') : typeof b.message === 'string' ? b.message : fallback;
    return { detail: message, errors: b.errors };
  }
}
