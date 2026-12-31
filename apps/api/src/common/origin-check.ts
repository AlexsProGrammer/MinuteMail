import { NextFunction, Request, Response } from 'express';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

/**
 * Refuses requests that change something unless they come from the app itself, so
 * that another website cannot use a visitor's session. Browsers always send
 * "Origin" with such requests, so a missing one is refused too.
 */
export function originCheck(allowedOrigin: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (SAFE_METHODS.includes(req.method) || req.headers.origin === allowedOrigin) return next();
    res.status(403).json({ statusCode: 403, message: 'Request from a foreign origin' });
  };
}
