'use strict';

// The audit trail is append-only: PostgreSQL rejects UPDATE and DELETE on
// audit_logs from any client, including a compromised application path or a
// manual SQL session. INSERT and TRUNCATE (used only by disposable test
// databases) are unaffected. Removing history requires an explicit migration.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `CREATE OR REPLACE FUNCTION "audit_logs_reject_modification"()
         RETURNS trigger
         LANGUAGE plpgsql
         AS $$
         BEGIN
           RAISE EXCEPTION 'audit_logs is append-only: % is not allowed', TG_OP
             USING ERRCODE = 'insufficient_privilege';
         END;
         $$`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `CREATE TRIGGER "audit_logs_append_only"
         BEFORE UPDATE OR DELETE ON "audit_logs"
         FOR EACH ROW EXECUTE FUNCTION "audit_logs_reject_modification"()`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        'DROP TRIGGER IF EXISTS "audit_logs_append_only" ON "audit_logs"',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP FUNCTION IF EXISTS "audit_logs_reject_modification"()',
        { transaction },
      );
    });
  },
};
