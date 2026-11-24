'use strict';

const COORDINATE_SOURCES = ['MANUAL', 'GEOCODING_PROVIDER'];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'geographies',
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
          latitude: {
            type: Sequelize.DOUBLE,
            allowNull: false,
          },
          longitude: {
            type: Sequelize.DOUBLE,
            allowNull: false,
          },
          location_description: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          elevation_meters: {
            type: Sequelize.DOUBLE,
            allowNull: true,
          },
          area_km2: {
            type: Sequelize.DOUBLE,
            allowNull: true,
          },
          coordinates_source: {
            type: Sequelize.ENUM(...COORDINATE_SOURCES),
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

      // One geography record per village.
      await queryInterface.addIndex('geographies', ['village_id'], {
        unique: true,
        name: 'geographies_village_id_unique',
        transaction,
      });

      await queryInterface.sequelize.query(
        `ALTER TABLE "geographies"
         ADD CONSTRAINT "geographies_latitude_range"
         CHECK ("latitude" BETWEEN -90 AND 90)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "geographies"
         ADD CONSTRAINT "geographies_longitude_range"
         CHECK ("longitude" BETWEEN -180 AND 180)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "geographies"
         ADD CONSTRAINT "geographies_elevation_range"
         CHECK ("elevation_meters" BETWEEN -500 AND 3000)`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "geographies"
         ADD CONSTRAINT "geographies_area_positive"
         CHECK ("area_km2" > 0)`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('geographies', { transaction });
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_geographies_coordinates_source";',
        { transaction },
      );
    });
  },
};
