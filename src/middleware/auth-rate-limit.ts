import { rateLimit } from 'express-rate-limit';
import type { Response } from 'express';

const sendRateLimitError = (
  res: Response,
  message: string,
): void => {
  res.setHeader('Cache-Control', 'no-store');

  res.status(429).json({
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message,
    },
  });
};

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, res) => {
    sendRateLimitError(
      res,
      'Too many failed login attempts. Please try again later.',
    );
  },
});

export const registrationRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => {
    sendRateLimitError(
      res,
      'Too many registration requests. Please try again later.',
    );
  },
});
