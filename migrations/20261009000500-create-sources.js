'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable('sources', {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        title: { type: Sequelize.STRING(255), allowNull: false },
        url: { type: Sequelize.TEXT, allowNull: true },
        reference: { type: Sequelize.TEXT, allowNull: true },
        created_at: { type: Sequelize.DATE, allowNull: false },
        updated_at: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });

      await queryInterface.sequelize.query(
        `ALTER TABLE "sources"
         ADD CONSTRAINT "sources_title_not_blank" CHECK ("title" ~ '[^[:space:]]'),
         ADD CONSTRAINT "sources_has_citation" CHECK (
           COALESCE("url" ~ '[^[:space:]]', FALSE)
           OR COALESCE("reference" ~ '[^[:space:]]', FALSE)
         )`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('sources');
  },
};
