
import { z } from 'zod';
import {
  emptyParams,
  emptyQuery,
} from './common.validator';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email must not exceed 254 characters')
  .email('Invalid email address');

const registrationPassword = z
  .string()
  .min(12, 'Password must contain at least 12 characters')
  .max(128, 'Password must not exceed 128 characters');

const loginPassword = z
  .string()
  .min(1, 'Password is required')
  .max(128);

export const registerSchema = z.object({
  body: z
    .object({
      email,
      password: registrationPassword,
    })
    .strict(),
  params: emptyParams,
  query: emptyQuery,
});

export const loginSchema = z.object({
  body: z
    .object({
      email,
      password: loginPassword,
    })
    .strict(),
  params: emptyParams,
  query: emptyQuery,
});

export const getMeSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: emptyParams,
  query: emptyQuery,
});
