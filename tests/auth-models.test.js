const { Sequelize, DataTypes } = require('sequelize');
const {
  initializeModels,
  Role,
  User,
  ROLE_CODES,
} = require('../src/models');

describe('Authentication model definitions', () => {
  beforeAll(() => {
    const database = new Sequelize(
      'postgres://test:test@localhost:5432/qaryati_test',
      { logging: false },
    );

    initializeModels(database);
  });

  it('uses UUID primary keys and a role foreign key', () => {
    for (const model of [Role, User]) {
      expect(model.rawAttributes.id.primaryKey).toBe(true);
      expect(model.rawAttributes.id.type).toBeInstanceOf(
        DataTypes.UUID,
      );
    }

    expect(User.rawAttributes.roleId.allowNull).toBe(false);
    expect(User.rawAttributes.passwordHash.allowNull).toBe(false);
  });

  it('defines User and Role associations', () => {
    expect(User.associations.role.target).toBe(Role);
    expect(Role.associations.users.target).toBe(User);
    expect(User.associations.role.foreignKey).toBe('roleId');
  });

  it('supports the expected roles', () => {
    expect(ROLE_CODES).toEqual([
      'ADMIN',
      'EDITOR',
      'VIEWER',
    ]);
  });

  it('excludes password hashes from the default scope', () => {
    expect(
      User.options.defaultScope.attributes.exclude,
    ).toContain('passwordHash');

    expect(User.options.scopes.withPasswordHash)
      .toBeDefined();
  });
});
