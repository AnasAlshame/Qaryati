'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex(
        'village_names',
        'village_names_unique_name_per_type',
        { transaction },
      );
      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX "village_names_unique_name_per_type"
         ON "village_names" ("village_id", lower("name"), "language", "type")`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex(
        'village_names',
        'village_names_unique_name_per_type',
        { transaction },
      );
      await queryInterface.addIndex(
        'village_names',
        ['village_id', 'name', 'language', 'type'],
        {
          unique: true,
          name: 'village_names_unique_name_per_type',
          transaction,
        },
      );
    });
  },
};

