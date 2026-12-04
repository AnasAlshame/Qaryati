import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error';

const ALLOWED_METHODS = 'GET,POST,PUT,PATCH,DELETE';
const ALLOWED_HEADERS = 'Authorization,Content-Type,X-Request-Id';
const EXPOSED_HEADERS = 'X-Request-Id,RateLimit,RateLimit-Policy,Retry-After';
const PREFLIGHT_MAX_AGE_SECONDS = '600';

/**
 * Exact-match CORS allowlist. The default empty list allows no cross-origin access.
 *
 * - Authentication uses bearer tokens, not cookies, so credentials are never allowed
 *   (`Access-Control-Allow-Credentials` is never sent) and wildcards are rejected
 *   by configuration validation.
 * - Same-origin and non-browser clients send no `Origin` header and are unaffected.
 * - A preflight from an origin not on the list is refused with 403. Simple requests
 *   get no CORS headers, so the browser withholds the response.
 */
export const createCorsMiddleware = (allowedOrigins: readonly string[]): RequestHandler => {
  const allowed = new Set(allowedOrigins);

  return (req, res, next) => {
    const origin = req.header('origin');
    if (!origin) return next();

    res.vary('Origin');
    const isAllowed = allowed.has(origin);
    const isPreflight =
      req.method === 'OPTIONS' && req.header('access-control-request-method') !== undefined;

    if (!isAllowed) {
      if (isPreflight) {
        return next(new AppError('Origin not allowed', 403, 'CORS_ORIGIN_DENIED'));
      }
      return next();
    }

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Expose-Headers', EXPOSED_HEADERS);

    if (isPreflight) {
      res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
      res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);
      res.setHeader('Access-Control-Max-Age', PREFLIGHT_MAX_AGE_SECONDS);
      return res.status(204).end();
    }

    return next();
  };
};
