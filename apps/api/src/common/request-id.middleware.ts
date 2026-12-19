import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * Gives every request an ID, sent back in the X-Request-Id header and in
 * every error body, and written with the server's log of an unexpected error:
 * a user who quotes it leads straight to the log line. Always made here, never
 * taken from the caller, so nobody can forge or repeat one.
 */
export function requestIdMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  next();
}

/** The request's ID, or a new one when the request failed before it got one. */
export function requestIdOf(res: Response): string {
  const id = res.locals.requestId as unknown;
  if (typeof id === 'string') return id;
  const fresh = randomUUID();
  res.locals.requestId = fresh;
  if (!res.headersSent) res.setHeader(REQUEST_ID_HEADER, fresh);
  return fresh;
}
