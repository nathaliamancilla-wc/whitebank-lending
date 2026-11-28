import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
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
  422: 'Business rule not met',
  429: 'Too many requests',
  500: 'Something went wrong',
  503: 'Service unavailable',
};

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
    const req = ctx.getRequest<RequestWithId>();
    const res = ctx.getResponse<Response>();
    const problem = this.toProblem(exception, req);

    if (problem.status >= 500) {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(`[${problem.requestId ?? '-'}] ${req.method} ${req.originalUrl}: ${err.message}`, err.stack);
    }

    res.status(problem.status).type('application/problem+json').json(problem);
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
