'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      // Append-only revisions: the highest revision per village is the current overview.
      await queryInterface.createTable(
        'historical_overviews',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          village_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'villages', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          revision: {
            type: Sequelize.INTEGER,
            allowNull: false,
          },
          summary: {
            type: Sequelize.TEXT,
            allowNull: false,
          },
          sources: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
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

      await queryInterface.addIndex('historical_overviews', ['village_id', 'revision'], {
        unique: true,
        name: 'historical_overviews_village_revision_unique',
        transaction,
      });
      await queryInterface.sequelize.query(
        `ALTER TABLE "historical_overviews"
         ADD CONSTRAINT "historical_overviews_revision_positive" CHECK ("revision" >= 1),
         ADD CONSTRAINT "historical_overviews_summary_not_blank" CHECK (btrim("summary") <> ''),
         ADD CONSTRAINT "historical_overviews_sources_is_array"
           CHECK (jsonb_typeof("sources") = 'array')`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('historical_overviews');
  },
};
