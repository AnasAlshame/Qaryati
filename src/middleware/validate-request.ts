import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { RequestValidationError } from '../errors/app-error';
import type { ValidatedRequestData } from '../interfaces/request.interface';

export const validateRequest = (
  schema: ZodTypeAny,
): RequestHandler => (req, _res, next) => {
  const result = schema.safeParse({
    body: req.body,
    params: req.params,
    query: req.query,
  });

  if (!result.success) {
    return next(
      new RequestValidationError(
        'Request validation failed',
        result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      ),
    );
  }

  req.validated = Object.freeze(result.data as ValidatedRequestData);
  return next();
};
