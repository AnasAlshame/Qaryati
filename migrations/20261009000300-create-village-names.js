'use strict';

const NAME_TYPES = [
  'CURRENT',
  'ALTERNATIVE',
  'TRANSLITERATION',
  'FORMER',
  'HISTORICAL',
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'village_names',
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
          name: {
            type: Sequelize.STRING(255),
            allowNull: false,
          },
          language: {
            type: Sequelize.STRING(10),
            allowNull: false,
          },
          type: {
            type: Sequelize.ENUM(...NAME_TYPES),
            allowNull: false,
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

      await queryInterface.addIndex('village_names', ['village_id'], {
        name: 'village_names_village_id_idx',
        transaction,
      });
      await queryInterface.addIndex('village_names', ['village_id', 'type'], {
        name: 'village_names_village_id_type_idx',
        transaction,
      });
      await queryInterface.addIndex(
        'village_names',
        ['village_id', 'name', 'language', 'type'],
        {
          unique: true,
          name: 'village_names_unique_name_per_type',
          transaction,
        },
      );
      await queryInterface.addIndex('village_names', ['village_id', 'language'], {
        unique: true,
        where: { type: 'CURRENT' },
        name: 'village_names_one_current_per_language',
        transaction,
      });
      await queryInterface.sequelize.query(
        `ALTER TABLE "village_names"
         ADD CONSTRAINT "village_names_name_not_blank"
         CHECK (btrim("name") <> '')`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "village_names"
         ADD CONSTRAINT "village_names_language_format"
         CHECK ("language" ~ '^[a-z]{2,3}(-[A-Za-z0-9]+)*$')`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('village_names', { transaction });
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_village_names_type";',
        { transaction },
      );
    });
  },
};
