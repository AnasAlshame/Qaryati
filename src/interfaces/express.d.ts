import type { ValidatedRequestData } from './request.interface';

declare global {
  namespace Express {
    interface Request {
      validated: ValidatedRequestData;
      id?: string;
    }
  }
}

export {};
