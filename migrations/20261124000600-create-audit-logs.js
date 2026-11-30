'use strict';

const AUDIT_ACTIONS = ['CREATE', 'UPDATE', 'DELETE'];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'audit_logs',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          // Opaque identifier from the authentication context. Stored as text so the
          // audit trail does not depend on the users table and survives user removal.
          actor_id: {
            type: Sequelize.STRING(64),
            allowNull: false,
          },
          actor_role: {
            type: Sequelize.STRING(50),
            allowNull: true,
          },
          action: {
            type: Sequelize.ENUM(...AUDIT_ACTIONS),
            allowNull: false,
          },
          entity_type: {
            type: Sequelize.STRING(100),
            allowNull: false,
          },
          entity_id: {
            type: Sequelize.STRING(64),
            allowNull: false,
          },
          // Deliberately no foreign key: audit records must outlive deleted villages.
          village_id: {
            type: Sequelize.UUID,
            allowNull: true,
          },
          changes: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: {},
          },
          created_at: {
            type: Sequelize.DATE,
            allowNull: false,
          },
        },
        { transaction },
      );

      await queryInterface.addIndex('audit_logs', ['entity_type', 'entity_id'], {
        name: 'audit_logs_entity_idx',
        transaction,
      });
      await queryInterface.addIndex('audit_logs', ['actor_id', 'created_at'], {
        name: 'audit_logs_actor_created_at_idx',
        transaction,
      });
      await queryInterface.addIndex('audit_logs', ['village_id', 'created_at'], {
        name: 'audit_logs_village_created_at_idx',
        transaction,
      });
      await queryInterface.sequelize.query(
        `ALTER TABLE "audit_logs"
         ADD CONSTRAINT "audit_logs_actor_id_not_blank" CHECK (btrim("actor_id") <> '')`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('audit_logs', { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_audit_logs_action";', {
        transaction,
      });
    });
  },
};
