
'use strict';

const ROLES = [
  {
    id: '40000000-0000-4000-8000-000000000001',
    code: 'ADMIN',
    description: 'System administration and user management',
  },
  {
    id: '40000000-0000-4000-8000-000000000002',
    code: 'EDITOR',
    description: 'Manage authorized village information',
  },
  {
    id: '40000000-0000-4000-8000-000000000003',
    code: 'VIEWER',
    description: 'Read village information',
  },
];

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const now = new Date();

      for (const role of ROLES) {
        await queryInterface.sequelize.query(
          `INSERT INTO "roles"
           ("id", "code", "description", "created_at", "updated_at")
           VALUES (:id, :code, :description, :now, :now)
           ON CONFLICT ("code") DO NOTHING`,
          {
            replacements: {
              ...role,
              now,
            },
            transaction,
          },
        );
      }
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const role of ROLES) {
        await queryInterface.sequelize.query(
          `DELETE FROM "roles" AS role
           WHERE role."id" = :id
             AND role."code" = :code
             AND role."description" IS NOT DISTINCT FROM :description
             AND NOT EXISTS (
               SELECT 1
               FROM "users" AS app_user
               WHERE app_user."role_id" = role."id"
             )`,
          {
            replacements: role,
            transaction,
          },
        );
      }
    });
  },
};
