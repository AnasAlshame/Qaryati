import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/app-error';

interface BodyParserError extends Error {
  status?: number;
  type?: string;
}

export const requestBodyErrorHandler: ErrorRequestHandler = (
  error: BodyParserError,
  _req,
  _res,
  next,
) => {
  if (
    error.type === 'entity.parse.failed' &&
    error.status === 400
  ) {
    return next(
      new AppError(
        'Malformed JSON request body',
        400,
        'INVALID_JSON',
      ),
    );
  }

  if (
    error.type === 'entity.too.large' &&
    error.status === 413
  ) {
    return next(
      new AppError(
        'Request body exceeds the allowed size',
        413,
        'PAYLOAD_TOO_LARGE',
      ),
    );
  }

  return next(error);
};
