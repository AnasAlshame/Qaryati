import type { Request, Response } from 'express';
import { sequelize } from '../config/database';
import { sendSuccess } from '../utils/api-response';

export const getHealth = async (_req: Request, res: Response) => {
  await sequelize.authenticate();
  return sendSuccess(res, {
    status: 'ok',
    database: 'connected',
    timestamp: new Date().toISOString(),
  });
};
