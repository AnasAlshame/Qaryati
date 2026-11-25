'use strict';

const ECONOMIC_SECTORS = [
  'AGRICULTURE',
  'CRAFTS',
  'INDUSTRY',
  'TRADE',
  'TOURISM',
  'SERVICES',
  'OTHER',
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'economic_activities',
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
          name_ar: {
            type: Sequelize.STRING(150),
            allowNull: false,
          },
          name_en: {
            type: Sequelize.STRING(150),
            allowNull: true,
          },
          sector: {
            type: Sequelize.STRING(32),
            allowNull: false,
          },
          description: {
            type: Sequelize.TEXT,
            allowNull: true,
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

      await queryInterface.addIndex(
        'economic_activities',
        ['village_id'],
        {
          name: 'economic_activities_village_id_idx',
          transaction,
        },
      );

      await queryInterface.addIndex(
        'economic_activities',
        ['village_id', 'sector'],
        {
          name: 'economic_activities_village_sector_idx',
          transaction,
        },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "economic_activities"
         ADD CONSTRAINT "economic_activities_name_not_blank"
         CHECK (btrim("name_ar") <> '')`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "economic_activities"
         ADD CONSTRAINT "economic_activities_valid_sector"
         CHECK ("sector" IN (
           'AGRICULTURE',
           'CRAFTS',
           'INDUSTRY',
           'TRADE',
           'TOURISM',
           'SERVICES',
           'OTHER'
         ))`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable(
        'economic_activities',
        { transaction },
      );
    });
  },
};
