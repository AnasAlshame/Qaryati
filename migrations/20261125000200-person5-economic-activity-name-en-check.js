'use strict';

// Tighten only the Person 5-owned economic_activities table.
// No existing data is deleted or rewritten. Existing invalid rows
// cause the migration to fail transactionally for manual review.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `ALTER TABLE "economic_activities"
         ADD CONSTRAINT "economic_activities_name_en_not_blank"
         CHECK ("name_en" IS NULL OR btrim("name_en") <> '')`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `ALTER TABLE "economic_activities"
         DROP CONSTRAINT "economic_activities_name_en_not_blank"`,
        { transaction },
      );
    });
  },
};
