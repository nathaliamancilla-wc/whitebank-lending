import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';
export const CLIENT_REQUEST_ID_HEADER = 'x-client-request-id';
const SAFE_ID = /^[A-Za-z0-9-]{8,64}$/;

export type RequestWithId = Request & { requestId?: string; clientRequestId?: string };

/**
 * Gives every request an ID generated here, echoed in the response header and
 * error bodies and stored in history, so a user-reported "ref" traces to the
 * server log line and no caller can choose it (A-29). A safe caller-supplied
 * ID is kept only for correlation: echoed as `x-client-request-id` and added
 * to log lines, never used as the request ID.
 */
export function requestIdMiddleware(req: RequestWithId, res: Response, next: NextFunction): void {
  const id = randomUUID();
  req.requestId = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  const incoming = req.header(REQUEST_ID_HEADER);
  if (incoming && SAFE_ID.test(incoming)) {
    req.clientRequestId = incoming;
    res.setHeader(CLIENT_REQUEST_ID_HEADER, incoming);
  }
  next();
}
