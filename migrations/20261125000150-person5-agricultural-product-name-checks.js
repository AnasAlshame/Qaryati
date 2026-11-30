'use strict';

// Add only constraints for Person 5's agricultural_products table.
// This migration never deletes, rewrites, or repairs existing records.
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `ALTER TABLE "agricultural_products"
         ADD CONSTRAINT "agricultural_products_name_ar_not_blank"
         CHECK (btrim("name_ar") <> '')`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "agricultural_products"
         ADD CONSTRAINT "agricultural_products_name_en_not_blank"
         CHECK ("name_en" IS NULL OR btrim("name_en") <> '')`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `ALTER TABLE "agricultural_products"
         DROP CONSTRAINT "agricultural_products_name_en_not_blank"`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "agricultural_products"
         DROP CONSTRAINT "agricultural_products_name_ar_not_blank"`,
        { transaction },
      );
    });
  },
};
