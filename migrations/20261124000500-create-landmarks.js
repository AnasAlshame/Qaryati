'use strict';

const LANDMARK_TYPES = [
  'ARCHAEOLOGICAL_SITE',
  'TRADITIONAL_BUILDING',
  'SPRING',
  'RELIGIOUS_SITE',
  'VIEWPOINT',
  'OTHER',
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'landmarks',
        {
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true },
          village_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'villages', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          type: {
            type: Sequelize.ENUM(...LANDMARK_TYPES),
            allowNull: false,
          },
          name: { type: Sequelize.STRING(255), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          historical_period: { type: Sequelize.STRING(255), allowNull: true },
          latitude: { type: Sequelize.DECIMAL(9, 6), allowNull: true },
          longitude: { type: Sequelize.DECIMAL(9, 6), allowNull: true },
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
        `CREATE UNIQUE INDEX "landmarks_unique_name_per_type"
         ON "landmarks" ("village_id", "type", lower("name"))`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "landmarks"
         ADD CONSTRAINT "landmarks_name_not_blank" CHECK (btrim("name") <> ''),
         ADD CONSTRAINT "landmarks_coordinates_paired"
           CHECK (("latitude" IS NULL) = ("longitude" IS NULL)),
         ADD CONSTRAINT "landmarks_latitude_range"
           CHECK ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90),
         ADD CONSTRAINT "landmarks_longitude_range"
           CHECK ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180),
         ADD CONSTRAINT "landmarks_sources_is_array"
           CHECK (jsonb_typeof("sources") = 'array')`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('landmarks', { transaction });
      await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_landmarks_type";', {
        transaction,
      });
    });
  },
};
