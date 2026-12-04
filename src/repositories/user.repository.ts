
import type { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import {
  initializeModels,
  Role,
  User,
} from '../models';
import type { RoleCode } from '../models';

interface QueryOptions {
  transaction?: Transaction;
}

interface CreateUserValues {
  email: string;
  passwordHash: string;
  roleId: string;
}

export class UserRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  findRoleByCode(
    code: RoleCode,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return Role.findOne({
      where: { code },
      ...options,
    });
  }

  findByEmail(
    email: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return User.findOne({
      where: { email },
      ...options,
    });
  }

  findByEmailForAuthentication(
    email: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return User.scope('withPasswordHash').findOne({
      where: { email },
      include: [
        {
          model: Role,
          as: 'role',
          attributes: ['id', 'code'],
        },
      ],
      ...options,
    });
  }

  findById(
    id: string,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return User.findByPk(id, {
      include: [
        {
          model: Role,
          as: 'role',
          attributes: ['id', 'code'],
        },
      ],
      ...options,
    });
  }

  createUser(
    values: CreateUserValues,
    options: QueryOptions = {},
  ) {
    this.initializeModels();

    return User.create(values, options);
  }

  findPage(filters: { offset: number; limit: number; roleId?: string; isActive?: boolean }) {
    this.initializeModels();

    return User.findAndCountAll({
      where: {
        ...(filters.roleId ? { roleId: filters.roleId } : {}),
        ...(filters.isActive === undefined ? {} : { isActive: filters.isActive }),
      },
      include: [{ model: Role, as: 'role', attributes: ['id', 'code'] }],
      order: [
        ['createdAt', 'ASC'],
        ['id', 'ASC'],
      ],
      offset: filters.offset,
      limit: filters.limit,
    });
  }

  findByIdForUpdate(id: string, transaction: Transaction) {
    this.initializeModels();

    return User.findByPk(id, {
      include: [{ model: Role, as: 'role', attributes: ['id', 'code'] }],
      transaction,
      lock: { level: transaction.LOCK.UPDATE, of: User },
    });
  }

  updateUser(
    user: User,
    values: { roleId?: string; isActive?: boolean },
    options: QueryOptions = {},
  ) {
    return user.update(values, options);
  }
}

export const userRepository = new UserRepository();
