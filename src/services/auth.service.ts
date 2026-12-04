import { UniqueConstraintError } from 'sequelize';
import { AppError, ConflictError } from '../errors/app-error';
import type { RoleCode, User } from '../models';
import {
  UserRepository,
  userRepository,
} from '../repositories/user.repository';
import {
  hashPassword,
  verifyPassword,
} from '../utils/password-hasher';

export interface RegisterInput {
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

const DEFAULT_ROLE: RoleCode = 'VIEWER';

// Public dummy hash used only to perform password verification work
// when the account does not exist or cannot authenticate.
const DUMMY_PASSWORD_HASH =
  'scrypt$32768$8$1$8f2a7cb92e0f68d433d05918bef1234a$' +
  '464970c10c6d6cd7f5de0a799016afd7df3e107ba255fa35cb9828e486de786e0' +
  'baf00e3fbe75a1232ead6ea41f647dd41ea5993f2e06a77442d64c148993b95';

const invalidCredentials = (): AppError =>
  new AppError(
    'Invalid email or password',
    401,
    'INVALID_CREDENTIALS',
  );

const duplicateEmail = (): ConflictError =>
  new ConflictError(
    'An account with this email already exists',
    'EMAIL_ALREADY_REGISTERED',
  );

const serializeUser = (user: User, role: RoleCode) => ({
  id: user.id,
  email: user.email,
  role,
  isActive: user.isActive,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export class AuthService {
  constructor(
    private readonly repository: UserRepository = userRepository,
    private readonly hash: typeof hashPassword = hashPassword,
    private readonly verify: typeof verifyPassword = verifyPassword,
  ) {}

  async register(input: RegisterInput) {
    const email = input.email.trim().toLowerCase();

    const existingUser = await this.repository.findByEmail(email);

    if (existingUser) {
      throw duplicateEmail();
    }

    const role = await this.repository.findRoleByCode(DEFAULT_ROLE);

    if (!role) {
      throw new AppError(
        'Account registration is temporarily unavailable',
        503,
        'REGISTRATION_UNAVAILABLE',
      );
    }

    const passwordHash = await this.hash(input.password);

    try {
      const user = await this.repository.createUser({
        email,
        passwordHash,
        roleId: role.id,
      });

      return serializeUser(user, DEFAULT_ROLE);
    } catch (error: unknown) {
      if (error instanceof UniqueConstraintError) {
        throw duplicateEmail();
      }

      throw error;
    }
  }

  async authenticateCredentials(input: LoginInput) {
    const email = input.email.trim().toLowerCase();

    const user =
      await this.repository.findByEmailForAuthentication(email);

    const candidateHash =
      user && user.isActive && user.role
        ? user.passwordHash
        : DUMMY_PASSWORD_HASH;

    // Always perform password verification for valid login requests.
    const passwordMatches = await this.verify(
      input.password,
      candidateHash,
    );

    if (
      !user ||
      !user.isActive ||
      !user.role ||
      !passwordMatches
    ) {
      throw invalidCredentials();
    }

    return serializeUser(user, user.role.code);
  }

  async getProfile(userId: string) {
    const user = await this.repository.findById(userId);

    if (!user || !user.isActive) {
      throw new AppError(
        'Authentication required',
        401,
        'UNAUTHORIZED',
      );
    }

    if (!user.role) {
      throw new AppError(
        'User role configuration is unavailable',
        500,
        'ROLE_CONFIGURATION_ERROR',
      );
    }

    return serializeUser(user, user.role.code);
  }
}

export const authService = new AuthService();
