'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'governorates',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          name_ar: {
            type: Sequelize.STRING(150),
            allowNull: false,
            unique: true,
          },
          name_en: {
            type: Sequelize.STRING(150),
            allowNull: false,
            unique: true,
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
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('governorates');
  },
};

