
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
}

export const userRepository = new UserRepository();
