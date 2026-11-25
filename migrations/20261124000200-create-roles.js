
'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'roles',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          code: {
            type: Sequelize.STRING(32),
            allowNull: false,
          },
          description: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
          },
          updated_at: {
            type: Sequelize.DATE,
            allowNull: false,
          },
        },
        { transaction },
      );

      await queryInterface.addIndex('roles', ['code'], {
        name: 'roles_code_unique_idx',
        unique: true,
        transaction,
      });

      await queryInterface.sequelize.query(
        `ALTER TABLE "roles"
         ADD CONSTRAINT "roles_valid_code"
         CHECK ("code" IN ('ADMIN', 'EDITOR', 'VIEWER'))`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('roles', { transaction });
    });
  },
};
