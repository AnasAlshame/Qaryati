'use strict';

// Optional link from a village to the local authority that governs it.
// The composite foreign key (local_authority_id, governorate_id) makes PostgreSQL
// reject a village whose local authority is in a different governorate.
// Deleting an authority clears only local_authority_id (PostgreSQL 15+ column-list
// SET NULL), so villages and their governorate are never touched. ON UPDATE NO ACTION
// stops an authority from being moved to another governorate while villages reference it
// (CASCADE would silently move those villages to the other governorate).
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn(
        'villages',
        'local_authority_id',
        { type: Sequelize.UUID, allowNull: true },
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "villages"
         ADD CONSTRAINT "villages_local_authority_same_governorate_fkey"
         FOREIGN KEY ("local_authority_id", "governorate_id")
         REFERENCES "local_authorities" ("id", "governorate_id")
         ON UPDATE NO ACTION
         ON DELETE SET NULL ("local_authority_id")`,
        { transaction },
      );
      await queryInterface.addIndex('villages', ['local_authority_id'], {
        name: 'villages_local_authority_id_idx',
        transaction,
      });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex('villages', 'villages_local_authority_id_idx', {
        transaction,
      });
      await queryInterface.sequelize.query(
        'ALTER TABLE "villages" DROP CONSTRAINT "villages_local_authority_same_governorate_fkey"',
        { transaction },
      );
      await queryInterface.removeColumn('villages', 'local_authority_id', { transaction });
    });
  },
};
