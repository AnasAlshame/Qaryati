import type { AuthenticatedUser } from './auth.interface';
import type { ValidatedRequestData } from './request.interface';

declare global {
  namespace Express {
    interface Request {
      validated: ValidatedRequestData;
      /** Set only by trusted authentication middleware (Person 5). */
      authenticatedUser?: AuthenticatedUser;
    }
  }
}

export {};
