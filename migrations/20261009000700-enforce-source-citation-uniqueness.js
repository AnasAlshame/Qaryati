'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `CREATE FUNCTION source_citation_digest(source_title text, source_url text, source_reference text)
         RETURNS bytea
         LANGUAGE SQL IMMUTABLE PARALLEL SAFE
         RETURN pg_catalog.sha256(pg_catalog.convert_to(
           pg_catalog.jsonb_build_array(source_title, source_url, source_reference)::text,
           'UTF8'
         ))`,
        { transaction },
      );

      try {
        await queryInterface.sequelize.query(
          `CREATE UNIQUE INDEX sources_citation_unique
           ON sources (source_citation_digest(title, url, reference))`,
          { transaction },
        );
      } catch (error) {
        if (error.parent?.code === '23505') {
          throw new Error(
            'Duplicate source citations exist. Resolve them before applying this migration.',
            { cause: error },
          );
        }
        throw error;
      }
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.removeIndex('sources', 'sources_citation_unique', { transaction });
      await queryInterface.sequelize.query(
        'DROP FUNCTION source_citation_digest(text, text, text)',
        { transaction },
      );
    });
  },
};
