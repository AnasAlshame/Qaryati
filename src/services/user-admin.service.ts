import type { Sequelize } from 'sequelize';
import { sequelize } from '../config/database';
import { AppError, ConflictError, NotFoundError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import type { Pagination } from '../interfaces/pagination.interface';
import type { RoleCode, User } from '../models';
import { UserRepository, userRepository } from '../repositories/user.repository';
import { hashPassword } from '../utils/password-hasher';
import { AuditService, auditService } from './audit.service';

export interface ListUsersInput {
  page: number;
  limit: number;
  role?: RoleCode;
  isActive?: boolean;
}

export interface UpdateUserAccessInput {
  role?: RoleCode;
  isActive?: boolean;
}

const serializeUser = (user: User) => ({
  id: user.id,
  email: user.email,
  role: user.role?.code ?? null,
  isActive: user.isActive,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

/**
 * Account administration (ADMIN only at the route level).
 *
 * Role and status changes apply to already-issued tokens on their next request,
 * because authentication reloads the user from the database on every request.
 */
export class UserAdminService {
  constructor(
    private readonly repository: UserRepository = userRepository,
    private readonly audit: AuditService = auditService,
    private readonly database: Sequelize = sequelize,
  ) {}

  async list(input: ListUsersInput): Promise<{
    users: ReturnType<typeof serializeUser>[];
    pagination: Pagination;
  }> {
    let roleId: string | undefined;
    if (input.role) {
      const role = await this.repository.findRoleByCode(input.role);
      if (!role) return { users: [], pagination: this.pagination(input, 0) };
      roleId = role.id;
    }
    const { rows, count } = await this.repository.findPage({
      offset: (input.page - 1) * input.limit,
      limit: input.limit,
      roleId,
      isActive: input.isActive,
    });
    return { users: rows.map(serializeUser), pagination: this.pagination(input, count) };
  }

  async updateAccess(userId: string, input: UpdateUserAccessInput, actor: AuditActor) {
    // An administrator can't demote or deactivate their own account, so at least one
    // active ADMIN always remains and nobody locks themselves out by mistake.
    if (userId === actor.id) {
      throw new ConflictError(
        'Administrators cannot change their own role or status',
        'CANNOT_MODIFY_OWN_ACCOUNT',
      );
    }

    return this.database.transaction(async (transaction) => {
      const user = await this.repository.findByIdForUpdate(userId, transaction);
      if (!user) throw new NotFoundError('User not found', 'USER_NOT_FOUND');
      const before = serializeUser(user);

      const changes: { roleId?: string; isActive?: boolean } = {};
      if (input.role) {
        const role = await this.repository.findRoleByCode(input.role, { transaction });
        if (!role) {
          throw new AppError('Role configuration is unavailable', 500, 'ROLE_CONFIGURATION_ERROR');
        }
        changes.roleId = role.id;
      }
      if (input.isActive !== undefined) changes.isActive = input.isActive;

      await this.repository.updateUser(user, changes, { transaction });
      const refreshed = await this.repository.findById(userId, { transaction });
      const after = serializeUser(refreshed ?? user);
      await this.audit.record(
        { actor, action: 'UPDATE', entityType: 'User', entityId: userId, before, after },
        transaction,
      );
      return after;
    });
  }

  /**
   * Creates the first ADMIN from operator-supplied credentials (CLI only, never HTTP).
   * It is idempotent: an existing ADMIN with the same email is left unchanged.
   */
  async bootstrapAdmin(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    return this.database.transaction(async (transaction) => {
      const adminRole = await this.repository.findRoleByCode('ADMIN', { transaction });
      if (!adminRole) {
        throw new Error('ADMIN role is missing; run the role seeder first (npm run db:seed)');
      }
      const existing = await this.repository.findByEmail(normalizedEmail, { transaction });
      if (existing) {
        if (existing.roleId !== adminRole.id) {
          throw new Error(
            'An account with this email exists but is not an ADMIN; promote it through PATCH /api/v1/users/:id',
          );
        }
        return { created: false, id: existing.id };
      }
      const user = await this.repository.createUser(
        { email: normalizedEmail, passwordHash: await hashPassword(password), roleId: adminRole.id },
        { transaction },
      );
      await this.audit.record(
        {
          actor: { id: 'system:bootstrap-admin', role: 'SYSTEM' },
          action: 'CREATE',
          entityType: 'User',
          entityId: user.id,
          after: { email: normalizedEmail, role: 'ADMIN', isActive: true },
        },
        transaction,
      );
      return { created: true, id: user.id };
    });
  }

  private pagination(input: ListUsersInput, count: number): Pagination {
    return {
      page: input.page,
      limit: input.limit,
      totalItems: count,
      totalPages: Math.ceil(count / input.limit),
    };
  }
}

export const userAdminService = new UserAdminService();
