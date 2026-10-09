import { z } from 'zod';

export const uuid = z.string().uuid('Must be a valid UUID');
export const emptyParams = z.object({});
export const emptyQuery = z.object({});
