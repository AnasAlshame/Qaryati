import { z } from 'zod';

export const uuid = z.string().uuid('Must be a valid UUID');
export const emptyParams = z.object({});
export const emptyQuery = z.object({});

/** Arabic display name: must contain Arabic script. `max` matches the column size. */
export const arabicName = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'Arabic name is required')
    .max(max, `Arabic name must not exceed ${max} characters`)
    .regex(/[؀-ۿ]/u, 'Arabic name must contain Arabic characters');

/** English (Latin-script) display name. `max` matches the column size. */
export const englishName = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'English name cannot be empty')
    .max(max, `English name must not exceed ${max} characters`)
    .regex(/[A-Za-z]/u, 'English name must contain Latin characters');
