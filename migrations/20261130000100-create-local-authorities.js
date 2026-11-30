'use strict';

// Local (municipal) governing bodies. Each belongs to exactly one governorate
// and may serve one or more villages.
const AUTHORITY_TYPES = [
  'MUNICIPALITY',
  'VILLAGE_COUNCIL',
  'LOCAL_COUNCIL',
  'JOINT_SERVICES_COUNCIL',
  'PROJECTS_COMMITTEE',
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'local_authorities',
        {
          id: { type: Sequelize.UUID, allowNull: false, primaryKey: true },
          governorate_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'governorates', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          name_ar: { type: Sequelize.STRING(255), allowNull: false },
          name_en: { type: Sequelize.STRING(255), allowNull: true },
          authority_type: { type: Sequelize.STRING(32), allowNull: false },
          created_at: { type: Sequelize.DATE, allowNull: false },
          updated_at: { type: Sequelize.DATE, allowNull: false },
        },
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "local_authorities"
         ADD CONSTRAINT "local_authorities_name_ar_not_blank" CHECK (btrim("name_ar") <> ''),
         ADD CONSTRAINT "local_authorities_name_en_not_blank"
           CHECK ("name_en" IS NULL OR btrim("name_en") <> ''),
         ADD CONSTRAINT "local_authorities_type_valid"
           CHECK ("authority_type" IN (${AUTHORITY_TYPES.map((type) => `'${type}'`).join(', ')})),
         -- Target of the composite foreign key from villages: it guarantees that a
         -- village and its local authority are in the same governorate.
         ADD CONSTRAINT "local_authorities_id_governorate_unique" UNIQUE ("id", "governorate_id")`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX "local_authorities_unique_name_per_governorate"
         ON "local_authorities" ("governorate_id", lower(btrim("name_ar")))`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('local_authorities');
  },
};
