/**
 * Disposable fixture for the authenticated write benchmark
 * (performance/authenticated-writes.js). Test databases only.
 *
 *   npx --no-install tsx scripts/write-performance.ts seed     # governorate, village, EDITOR
 *   npx --no-install tsx scripts/write-performance.ts cleanup  # removes benchmark rows
 *
 * The EDITOR password comes from WRITE_BENCH_PASSWORD (12+ characters), never from code.
 * Cleanup removes the sources and population records the run created, the fixture
 * village and governorate, and the benchmark user. Audit entries stay, because
 * audit_logs is append-only by design. Use a disposable database.
 */
import { Op } from 'sequelize';
import { disconnectDatabase, sequelize } from '../src/config/database';
import { env } from '../src/config/env';
import {
  Governorate,
  initializeModels,
  PopulationRecord,
  Role,
  Source,
  User,
  Village,
  VillageName,
} from '../src/models';
import { hashPassword } from '../src/utils/password-hasher';

const GOVERNORATE_ID = '0b5e7c00-0000-4000-8000-000000000001';
const VILLAGE_ID = '0b5e7c00-0000-4000-8000-000000000002';
const GOVERNORATE_NAME = 'Write benchmark fixture';
const EDITOR_EMAIL = 'write-benchmark-editor@example.test';
/** Every source the k6 scenario creates starts with this prefix. */
const SOURCE_PREFIX = 'k6-write-bench';

async function seed() {
  const password = process.env.WRITE_BENCH_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error('Set WRITE_BENCH_PASSWORD (12+ characters) for the benchmark EDITOR.');
  }
  const editorRole = await Role.findOne({ where: { code: 'EDITOR' } });
  if (!editorRole) throw new Error('Run the role seeder first (npm run db:seed).');

  await sequelize.transaction(async (transaction) => {
    await Governorate.create(
      { id: GOVERNORATE_ID, nameAr: 'بيانات اختبار أداء الكتابة', nameEn: GOVERNORATE_NAME },
      { transaction },
    );
    await Village.create({ id: VILLAGE_ID, governorateId: GOVERNORATE_ID, nameOrigin: null }, { transaction });
    await VillageName.create(
      { villageId: VILLAGE_ID, name: 'قرية اختبار الكتابة', language: 'ar', type: 'CURRENT' },
      { transaction },
    );
    await User.create(
      { email: EDITOR_EMAIL, passwordHash: await hashPassword(password), roleId: editorRole.id },
      { transaction },
    );
  });
  console.log(`VILLAGE_ID=${VILLAGE_ID}`);
  console.log(`EDITOR_EMAIL=${EDITOR_EMAIL}`);
}

async function cleanup() {
  await sequelize.transaction(async (transaction) => {
    const sources = await Source.findAll({
      where: { title: { [Op.startsWith]: SOURCE_PREFIX } },
      attributes: ['id'],
      transaction,
    });
    const sourceIds = sources.map(({ id }) => id);
    const records = await PopulationRecord.destroy({ where: { sourceId: sourceIds }, transaction });
    await Source.destroy({ where: { id: sourceIds }, transaction });
    await Village.destroy({ where: { id: VILLAGE_ID, governorateId: GOVERNORATE_ID }, transaction });
    await Governorate.destroy({ where: { id: GOVERNORATE_ID, nameEn: GOVERNORATE_NAME }, transaction });
    await User.destroy({ where: { email: EDITOR_EMAIL }, transaction });
    console.log(`Removed ${sourceIds.length} sources and ${records} population records.`);
  });
}

async function main() {
  if (env.nodeEnv !== 'test') throw new Error('Use an isolated database with NODE_ENV=test.');
  initializeModels(sequelize);
  switch (process.argv[2]) {
    case 'seed':
      return seed();
    case 'cleanup':
      return cleanup();
    default:
      throw new Error('Expected seed or cleanup.');
  }
}

void main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Write benchmark fixture failed.');
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
