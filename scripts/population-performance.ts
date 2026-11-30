import { QueryTypes } from 'sequelize';
import { sequelize, disconnectDatabase } from '../src/config/database';
import { env } from '../src/config/env';
import { Governorate, initializeModels, PopulationRecord, Source, Village, VillageName } from '../src/models';
import { populationRepository } from '../src/repositories/population.repository';

const fixtureId = (kind: number, index: number) =>
  `089c75b${kind}-6f4d-442a-af37-${String(index).padStart(12, '0')}`;
const governorateId = fixtureId(0, 1);
const governorateName = 'Population performance fixture';
const villages = Array.from({ length: 50 }, (_, index) => ({
  id: fixtureId(1, index + 1),
  governorateId,
}));
const sources = Array.from({ length: 5 }, (_, index) => ({
  id: fixtureId(2, index + 1),
  title: `Population benchmark source ${index + 1}`,
  reference: 'Synthetic fixture',
}));
const targetVillageId = fixtureId(1, 1);

async function seed() {
  const records = villages.flatMap(({ id: villageId }) =>
    sources.flatMap(({ id: sourceId }, sourceIndex) =>
      Array.from({ length: 100 }, (_, index) => ({
        villageId, sourceId, year: 1900 + index, population: 500 + index + sourceIndex,
      })),
    ),
  );

  await sequelize.transaction(async (transaction) => {
    await Governorate.create({
      id: governorateId, nameEn: governorateName, nameAr: 'بيانات اختبار أداء السكان',
    }, { transaction });
    await Village.bulkCreate(villages, { transaction });
    await VillageName.bulkCreate(villages.map(({ id }, index) => ({
      villageId: id, name: `قرية اختبار ${index + 1}`, language: 'ar', type: 'CURRENT',
    })), { transaction });
    await Source.bulkCreate(sources, { transaction });
    const batchSize = 1000;
    for (let offset = 0; offset < records.length; offset += batchSize) {
      await PopulationRecord.bulkCreate(records.slice(offset, offset + batchSize), { transaction });
    }
  });
  console.log(`Seeded ${villages.length} villages, ${sources.length} sources, ${records.length} records.`);
  console.log(`VILLAGE_ID=${targetVillageId}`);
}

async function cleanup() {
  await sequelize.transaction(async (transaction) => {
    const fixture = await Governorate.findOne({
      where: { id: governorateId, nameEn: governorateName },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!fixture) throw new Error('Population performance fixture was not found.');
    await Village.destroy({
      where: { governorateId, id: villages.map(({ id }) => id) }, transaction,
    });
    await Source.destroy({
      where: { id: sources.map(({ id }) => id), reference: 'Synthetic fixture' }, transaction,
    });
    await fixture.destroy({ transaction });
  });
}

async function explain() {
  await sequelize.query('ANALYZE population_records, sources');
  const statements: string[] = [];
  const rows = await populationRepository.findByVillage(targetVillageId, (sql) => {
    statements.push(sql.replace(/^Executing \(default\): /, ''));
  });
  if (!rows.length) throw new Error('Seed the performance fixture before measuring.');
  console.log(`Repository returned ${rows.length} records in ${statements.length} SQL query.`);

  const [statement] = statements;
  if (statements.length !== 1 || !statement || !/^SELECT\b/i.test(statement)) {
    throw new Error('Expected a single SELECT for records and sources.');
  }
  const plan = await sequelize.query<{ 'QUERY PLAN': string }>(
    `EXPLAIN (ANALYZE, BUFFERS) ${statement}`,
    { type: QueryTypes.SELECT, logging: false },
  );
  console.log(plan.map((row) => row['QUERY PLAN']).join('\n'));
}

async function main() {
  if (env.nodeEnv !== 'test') throw new Error('Use an isolated database with NODE_ENV=test.');
  initializeModels(sequelize);
  switch (process.argv[2]) {
    case 'seed': return seed();
    case 'explain': return explain();
    case 'cleanup': return cleanup();
    default: throw new Error('Expected seed, explain, or cleanup.');
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Population benchmark failed.');
  process.exitCode = 1;
}).finally(disconnectDatabase);
