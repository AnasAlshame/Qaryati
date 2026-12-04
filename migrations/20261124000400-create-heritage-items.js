'use strict';

const HERITAGE_CATEGORIES = [
  'CRAFT',
  'FOOD',
  'AGRICULTURAL_PRACTICE',
  'CUSTOM',
  'FOLKLORE',
  'MUSIC_DANCE',
  'DRESS',
  'OTHER',
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'heritage_items',
        {
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true },
          village_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'villages', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          category: {
            type: Sequelize.ENUM(...HERITAGE_CATEGORIES),
            allowNull: false,
          },
          name: { type: Sequelize.STRING(255), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          sources: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
          },
          created_at: { type: Sequelize.DATE, allowNull: false },
          updated_at: { type: Sequelize.DATE, allowNull: false },
        },
        { transaction },
      );

      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX "heritage_items_unique_name_per_category"
         ON "heritage_items" ("village_id", "category", lower("name"))`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "heritage_items"
         ADD CONSTRAINT "heritage_items_name_not_blank" CHECK (btrim("name") <> ''),
         ADD CONSTRAINT "heritage_items_sources_is_array"
           CHECK (jsonb_typeof("sources") = 'array')`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('heritage_items', { transaction });
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_heritage_items_category";',
        { transaction },
      );
    });
  },
};
