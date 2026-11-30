'use strict';

const CERTAINTY_LEVELS = ['CONFIRMED', 'PROBABLE', 'DISPUTED'];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable(
        'historical_events',
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
          },
          village_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'villages', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          title: {
            type: Sequelize.STRING(255),
            allowNull: false,
          },
          description: {
            type: Sequelize.TEXT,
            allowNull: true,
          },
          // Partial dates: only the known precision is stored, never an invented day/month.
          start_year: { type: Sequelize.INTEGER, allowNull: false },
          start_month: { type: Sequelize.SMALLINT, allowNull: true },
          start_day: { type: Sequelize.SMALLINT, allowNull: true },
          end_year: { type: Sequelize.INTEGER, allowNull: true },
          end_month: { type: Sequelize.SMALLINT, allowNull: true },
          end_day: { type: Sequelize.SMALLINT, allowNull: true },
          is_approximate: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          certainty: {
            type: Sequelize.ENUM(...CERTAINTY_LEVELS),
            allowNull: false,
            defaultValue: 'PROBABLE',
          },
          sources: {
            type: Sequelize.JSONB,
            allowNull: false,
            defaultValue: [],
          },
          created_at: { type: Sequelize.DATE, allowNull: false },
          updated_at: { type: Sequelize.DATE, allowNull: false },
        },
        { transaction },
      );

      await queryInterface.addIndex(
        'historical_events',
        ['village_id', 'start_year', 'start_month', 'start_day'],
        { name: 'historical_events_village_timeline_idx', transaction },
      );
      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX "historical_events_unique_per_date"
         ON "historical_events" (
           "village_id", lower("title"), "start_year",
           COALESCE("start_month", 0), COALESCE("start_day", 0)
         )`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE "historical_events"
         ADD CONSTRAINT "historical_events_title_not_blank" CHECK (btrim("title") <> ''),
         ADD CONSTRAINT "historical_events_start_year_not_zero" CHECK ("start_year" <> 0),
         ADD CONSTRAINT "historical_events_end_year_not_zero"
           CHECK ("end_year" IS NULL OR "end_year" <> 0),
         ADD CONSTRAINT "historical_events_start_month_range"
           CHECK ("start_month" IS NULL OR "start_month" BETWEEN 1 AND 12),
         ADD CONSTRAINT "historical_events_end_month_range"
           CHECK ("end_month" IS NULL OR "end_month" BETWEEN 1 AND 12),
         ADD CONSTRAINT "historical_events_start_day_needs_month"
           CHECK ("start_day" IS NULL OR ("start_month" IS NOT NULL AND "start_day" BETWEEN 1 AND 31)),
         ADD CONSTRAINT "historical_events_end_day_needs_month"
           CHECK ("end_day" IS NULL OR ("end_month" IS NOT NULL AND "end_day" BETWEEN 1 AND 31)),
         ADD CONSTRAINT "historical_events_end_month_needs_year"
           CHECK ("end_month" IS NULL OR "end_year" IS NOT NULL),
         ADD CONSTRAINT "historical_events_end_not_before_start_year"
           CHECK ("end_year" IS NULL OR "end_year" >= "start_year"),
         ADD CONSTRAINT "historical_events_sources_is_array"
           CHECK (jsonb_typeof("sources") = 'array')`,
        { transaction },
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable('historical_events', { transaction });
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_historical_events_certainty";',
        { transaction },
      );
    });
  },
};
