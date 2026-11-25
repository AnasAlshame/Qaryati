
import type { RoleCode } from '../models/role.model';
import type { ValidatedRequestData } from './request.interface';

declare global {
  namespace Express {
    interface Request {
      validated: ValidatedRequestData;
      id?: string;
      authenticatedUser?: {
        id: string;
        email: string;
        role: RoleCode;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
      };
    }
  }
}

export {};
