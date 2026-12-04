'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable('population_records', {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        village_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: 'villages', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE',
        },
        source_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: 'sources', key: 'id' },
          onUpdate: 'CASCADE',
          onDelete: 'RESTRICT',
        },
        year: { type: Sequelize.INTEGER, allowNull: false },
        population: { type: Sequelize.INTEGER, allowNull: false },
        created_at: { type: Sequelize.DATE, allowNull: false },
        updated_at: { type: Sequelize.DATE, allowNull: false },
      }, { transaction });

      await queryInterface.sequelize.query(
        `ALTER TABLE "population_records"
         ADD CONSTRAINT "population_records_year_positive" CHECK ("year" > 0),
         ADD CONSTRAINT "population_records_population_nonnegative" CHECK ("population" >= 0),
         ADD CONSTRAINT "population_records_village_year_source_unique"
           UNIQUE ("village_id", "year", "source_id")`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('population_records');
  },
};
