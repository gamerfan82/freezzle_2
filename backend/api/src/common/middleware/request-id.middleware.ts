import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/**
 * Ensures every request carries an `x-request-id` that can be correlated
 * between logs and the error envelope.
 *
 * Registered as global Express middleware in `main.ts` so it also covers
 * routes outside the API prefix (health, docs) without wildcard path patterns.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.headers['x-request-id'];
  const requestId = typeof incoming === 'string' && incoming.length > 0 ? incoming : randomUUID();

  req.headers['x-request-id'] = requestId;
  res.setHeader('x-request-id', requestId);
  next();
}
