import type { Response } from 'express';
import type { Pagination } from '../interfaces/pagination.interface';

interface SuccessOptions {
  statusCode?: number;
  meta?: unknown;
  pagination?: Pagination;
}

interface SuccessPayload<T> {
  success: true;
  data: T;
  meta?: unknown;
  pagination?: Pagination;
}

export const sendSuccess = <T>(
  res: Response,
  data: T,
  options: SuccessOptions = {},
): Response => {
  const { statusCode = 200, meta, pagination } = options;
  const payload: SuccessPayload<T> = { success: true, data };

  if (meta !== undefined) payload.meta = meta;
  if (pagination !== undefined) payload.pagination = pagination;

  return res.status(statusCode).json(payload);
};
