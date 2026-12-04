import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/app-error';
import { logger, sanitizeUrl } from '../utils/logger';

interface DatabaseError extends Error {
  parent?: { code?: string };
}

export const errorHandler: ErrorRequestHandler = (error: DatabaseError, req, res, _next) => {
  const isAppError = error instanceof AppError;
  const isUniqueConstraint = error.name === 'SequelizeUniqueConstraintError';
  const isForeignKeyViolation = error.name === 'SequelizeForeignKeyConstraintError';
  const isSerializationFailure = error.parent?.code === '40001';
  const statusCode = isAppError
    ? error.statusCode
    : isUniqueConstraint || isSerializationFailure || isForeignKeyViolation
      ? 409
      : 500;
  const isOperational =
    isAppError || isUniqueConstraint || isSerializationFailure || isForeignKeyViolation;

  if (!isOperational) {
    // Sanitize any potentially sensitive text from error.message / stack before logging
    logger.error('Unhandled internal server error', error, {
      requestId: req.id,
      url: sanitizeUrl(req.originalUrl || req.url),
      method: req.method,
    });
  }

  const payload: {
    success: false;
    error: { code: string; message: string; details?: unknown };
  } = {
    success: false,
    error: {
      code: isAppError
        ? error.code
        : isUniqueConstraint
          ? 'DUPLICATE_RESOURCE'
          : isForeignKeyViolation
            ? 'REFERENCE_CONFLICT'
            : isSerializationFailure
            ? 'TRANSACTION_CONFLICT'
            : 'INTERNAL_SERVER_ERROR',
      message: isUniqueConstraint
        ? 'A resource with the same unique values already exists'
        : isForeignKeyViolation
          ? 'The request references a resource that does not exist or is still in use'
          : isSerializationFailure
          ? 'The request conflicted with another transaction; please retry'
          : isOperational
            ? error.message
            : 'An unexpected error occurred',
    },
  };

  if (isAppError && error.details !== undefined) payload.error.details = error.details;
  // RFC 6750 §3: tell the client which scheme to use. All 401 causes (missing, malformed,
  // expired or forged token, unknown or inactive user) share one response, so nothing leaks.
  if (statusCode === 401) res.setHeader('WWW-Authenticate', 'Bearer realm="qaryati-api"');
  res.status(statusCode).json(payload);
};
