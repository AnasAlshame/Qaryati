'use strict';

const PLACE_TYPES = ['VILLAGE', 'CITY', 'OTHER'];
const PLACE_SOURCES = ['MANUAL', 'EXTERNAL_API'];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'nearby_places',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          village_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: {
              model: 'villages',
              key: 'id',
            },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          related_village_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: {
              model: 'villages',
              key: 'id',
            },
            onUpdate: 'CASCADE',
            onDelete: 'SET NULL',
          },
          name: {
            type: Sequelize.STRING(255),
            allowNull: false,
          },
          type: {
            type: Sequelize.ENUM(...PLACE_TYPES),
            allowNull: false,
          },
          distance_km: {
            type: Sequelize.DOUBLE,
            allowNull: true,
          },
          source: {
            type: Sequelize.ENUM(...PLACE_SOURCES),
            allowNull: false,
            defaultValue: 'MANUAL',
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

      await queryInterface.addIndex('nearby_places', ['village_id'], {
        name: 'nearby_places_village_id_idx',
        transaction,
      });
      await queryInterface.addIndex('nearby_places', ['related_village_id'], {
        name: 'nearby_places_related_village_id_idx',
        transaction,
      });

      // Case-insensitive uniqueness per village and place type.
      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX "nearby_places_unique_per_village"
         ON "nearby_places" ("village_id", lower("name"), "type")`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "nearby_places"
         ADD CONSTRAINT "nearby_places_name_not_blank"
         CHECK (btrim("name") <> '')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "nearby_places"
         ADD CONSTRAINT "nearby_places_distance_non_negative"
         CHECK ("distance_km" >= 0)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "nearby_places"
         ADD CONSTRAINT "nearby_places_not_self_related"
         CHECK ("related_village_id" IS NULL OR "related_village_id" <> "village_id")`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('nearby_places', { transaction });
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_nearby_places_type";',
        { transaction },
      );
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_nearby_places_source";',
        { transaction },
      );
    });
  },
};
