
'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'users',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          email: {
            type: Sequelize.STRING(254),
            allowNull: false,
          },
          password_hash: {
            type: Sequelize.STRING(255),
            allowNull: false,
          },
          role_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: {
              model: 'roles',
              key: 'id',
            },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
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

      await queryInterface.addIndex('users', ['email'], {
        name: 'users_email_unique_idx',
        unique: true,
        transaction,
      });

      await queryInterface.addIndex('users', ['role_id'], {
        name: 'users_role_id_idx',
        transaction,
      });

      await queryInterface.sequelize.query(
        `ALTER TABLE "users"
         ADD CONSTRAINT "users_email_normalized"
         CHECK (
           "email" = lower(btrim("email"))
           AND btrim("email") <> ''
         )`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "users"
         ADD CONSTRAINT "users_password_hash_not_blank"
         CHECK (btrim("password_hash") <> '')`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('users', { transaction });
    });
  },
};
