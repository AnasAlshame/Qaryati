'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'facilities',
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
          category: {
            type: Sequelize.STRING(32),
            allowNull: false,
          },
          description: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          address_ar: {
            type: Sequelize.STRING(255),
            allowNull: true,
          },
          contact_phone: {
            type: Sequelize.STRING(30),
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
        'facilities',
        ['village_id'],
        {
          name: 'facilities_village_id_idx',
          transaction,
        },
      );

      await queryInterface.addIndex(
        'facilities',
        ['village_id', 'category'],
        {
          name: 'facilities_village_category_idx',
          transaction,
        },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "facilities"
         ADD CONSTRAINT "facilities_name_not_blank"
         CHECK (btrim("name_ar") <> '')`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "facilities"
         ADD CONSTRAINT "facilities_valid_category"
         CHECK ("category" IN (
           'EDUCATION',
           'HEALTHCARE',
           'RELIGIOUS',
           'GOVERNMENT',
           'COMMUNITY',
           'CULTURAL',
           'SPORTS',
           'TRANSPORT',
           'UTILITIES',
           'OTHER'
         ))`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "facilities"
         ADD CONSTRAINT "facilities_optional_text_not_blank"
         CHECK (
           ("name_en" IS NULL OR btrim("name_en") <> '')
           AND
           ("address_ar" IS NULL OR btrim("address_ar") <> '')
           AND
           ("contact_phone" IS NULL OR btrim("contact_phone") <> '')
         )`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable(
        'facilities',
        { transaction },
      );
    });
  },
};
