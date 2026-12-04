
'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'agricultural_products',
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
        'agricultural_products',
        ['village_id'],
        {
          name: 'agricultural_products_village_id_idx',
          transaction,
        },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('agricultural_products');
  },
};
