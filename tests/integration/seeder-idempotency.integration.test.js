const {
  sequelize,
  connectDatabase,
  disconnectDatabase,
} = require('../../src/config/database');
const { initializeModels, Governorate, Village, VillageName } = require('../../src/models');
const villageSeeder = require('../../seeders/20261009000200-seed-villages');

describe('Village Seeder Idempotency, Collisions, and Partial Rerun Integration', () => {
  beforeAll(async () => {
    initializeModels(sequelize);
    await connectDatabase();
  });

  beforeEach(async () => {
    await sequelize.query(
      'TRUNCATE TABLE "village_names", "villages", "governorates" CASCADE',
    );
    // Seed governorates so foreign keys succeed
    const govSeeder = require('../../seeders/20261009000100-seed-governorates');
    await govSeeder.up(sequelize.getQueryInterface());
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('1. performs fresh database seeding cleanly', async () => {
    await villageSeeder.up(sequelize.getQueryInterface());
    const count = await Village.count();
    expect(count).toBe(5);

    const nameCount = await VillageName.count();
    expect(nameCount).toBe(18); // 4 + 3 + 3 + 5 + 3 = 18 names across 5 villages
  });

  it('2. is fully idempotent when run twice (no duplicate records, no errors)', async () => {
    await villageSeeder.up(sequelize.getQueryInterface());
    await villageSeeder.up(sequelize.getQueryInterface());

    const count = await Village.count();
    expect(count).toBe(5);

    const nameCount = await VillageName.count();
    expect(nameCount).toBe(18);
  });

  it('3. handles partial rerun with only some villages present without UUID collisions', async () => {
    // Insert all villages
    await villageSeeder.up(sequelize.getQueryInterface());
    // Delete village 4 and 5
    await Village.destroy({
      where: {
        id: [
          '20000000-0000-4000-8000-000000000004',
          '20000000-0000-4000-8000-000000000005',
        ],
      },
    });

    expect(await Village.count()).toBe(3);

    // Re-run seeder
    await villageSeeder.up(sequelize.getQueryInterface());

    expect(await Village.count()).toBe(5);
    expect(await VillageName.count()).toBe(18);
  });

  it('4. preserves existing villages with missing names and populates them safely', async () => {
    await villageSeeder.up(sequelize.getQueryInterface());

    // Delete one secondary name from village 1
    const deleted = await VillageName.destroy({
      where: { id: '30000000-0000-4000-8000-000100000004' },
    });
    expect(deleted).toBe(1);
    expect(await VillageName.count()).toBe(17);

    // Re-run seeder
    await villageSeeder.up(sequelize.getQueryInterface());

    expect(await VillageName.count()).toBe(18);
    const restored = await VillageName.findByPk('30000000-0000-4000-8000-000100000004');
    expect(restored).not.toBeNull();
  });

  it('5. handles user-modified CURRENT Arabic and English names without overwriting or unique-constraint violations', async () => {
    await villageSeeder.up(sequelize.getQueryInterface());

    const arrabaId = '20000000-0000-4000-8000-000000000001';
    // User modifies CURRENT Arabic name of Arraba to "عرابة البلد"
    await VillageName.update(
      { name: 'عرابة البلد' },
      { where: { villageId: arrabaId, language: 'ar', type: 'CURRENT' } },
    );
    // User modifies CURRENT English name of Arraba to "Arraba Town"
    await VillageName.update(
      { name: 'Arraba Town' },
      { where: { villageId: arrabaId, language: 'en', type: 'CURRENT' } },
    );

    // Re-run seeder - must NOT attempt to re-insert 'عرابة' as CURRENT or crash unique constraint
    await villageSeeder.up(sequelize.getQueryInterface());

    const currentAr = await VillageName.findOne({
      where: { villageId: arrabaId, language: 'ar', type: 'CURRENT' },
    });
    const currentEn = await VillageName.findOne({
      where: { villageId: arrabaId, language: 'en', type: 'CURRENT' },
    });

    expect(currentAr.name).toBe('عرابة البلد');
    expect(currentEn.name).toBe('Arraba Town');
    expect(await Village.count()).toBe(5);
    expect(await VillageName.count()).toBe(18);
  });

  it('6. preserves user-modified seeded name records on rollback and retains the parent village', async () => {
    await villageSeeder.up(sequelize.getQueryInterface());

    const attilId = '20000000-0000-4000-8000-000000000005';
    const translitNameId = '30000000-0000-4000-8000-000500000003';

    // User modified a seeded name record (e.g. edited spelling from '‘Attil' to 'Attil-West')
    await VillageName.update(
      { name: 'Attil-West' },
      { where: { id: translitNameId } },
    );

    // Execute seeder down()
    await villageSeeder.down(sequelize.getQueryInterface());

    // Because the seeded record was modified by a user, it must NOT be deleted!
    const modifiedName = await VillageName.findByPk(translitNameId);
    expect(modifiedName).not.toBeNull();
    expect(modifiedName.name).toBe('Attil-West');

    // And because Attil contains this preserved user-modified name, the village itself must be preserved!
    const attilVillage = await Village.findByPk(attilId);
    expect(attilVillage).not.toBeNull();
  });

  it('7. safely rolls back while preserving user custom names on demo villages and user villages', async () => {
    await villageSeeder.up(sequelize.getQueryInterface());

    const sebastiaId = '20000000-0000-4000-8000-000000000004';
    // User adds custom historical name to demonstration village Sebastia
    const customHistoricalName = await VillageName.create({
      id: '88000000-0000-4000-8000-000000000001',
      villageId: sebastiaId,
      name: 'اسم أثري خاص أضافه المستخدم',
      language: 'ar',
      type: 'HISTORICAL',
    });

    // User also creates their own independent village
    const customVillage = await Village.create({
      id: '99000000-0000-4000-8000-000000000001',
      nameOrigin: 'User custom origin',
      governorateId: '10000000-0000-4000-8000-000000000001',
    });
    await VillageName.create({
      id: '99000000-0000-4000-8000-000000000002',
      villageId: customVillage.id,
      name: 'قرية مخصصة بالكامل',
      language: 'ar',
      type: 'CURRENT',
    });

    // Execute seeder down()
    await villageSeeder.down(sequelize.getQueryInterface());

    // 1. Only unmodified demonstration names owned by the seeder should be deleted
    // 2. Demonstration villages that have NO user data are safely deleted
    // 3. Sebastia must be PRESERVED because it contains user's custom name!
    const sebastiaVillage = await Village.findByPk(sebastiaId);
    expect(sebastiaVillage).not.toBeNull();

    const retainedCustomName = await VillageName.findByPk(customHistoricalName.id);
    expect(retainedCustomName).not.toBeNull();
    expect(retainedCustomName.name).toBe('اسم أثري خاص أضافه المستخدم');

    // 4. Custom independent village must still exist intact!
    const userVillageFound = await Village.findByPk(customVillage.id);
    expect(userVillageFound).not.toBeNull();

    // 5. Verify unaugmented demo villages were safely removed
    const remainingVillages = await Village.findAll();
    const remainingIds = remainingVillages.map((v) => v.id);
    expect(remainingIds).toContain(sebastiaId);
    expect(remainingIds).toContain(customVillage.id);
    expect(remainingIds).not.toContain('20000000-0000-4000-8000-000000000001'); // Arraba removed
    expect(remainingIds).not.toContain('20000000-0000-4000-8000-000000000002'); // Deir Yassin removed
  });

  it('8. dynamically checks and preserves demo villages if future teammate tables reference them', async () => {
    await villageSeeder.up(sequelize.getQueryInterface());

    // Simulate a future teammate table referencing "villages" (e.g. population_records or geography)
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS "mock_teammate_records" (
        "id" UUID PRIMARY KEY,
        "village_id" UUID REFERENCES "villages"("id") ON DELETE CASCADE,
        "detail" TEXT
      );
    `);

    const einKaremId = '20000000-0000-4000-8000-000000000003';
    await sequelize.query(`
      INSERT INTO "mock_teammate_records" ("id", "village_id", "detail")
      VALUES ('77000000-0000-4000-8000-000000000001', '${einKaremId}', 'Teammate Population Data');
    `);

    try {
      // Execute seeder down()
      await villageSeeder.down(sequelize.getQueryInterface());

      // Ein Karem must NOT be deleted because it is referenced by a teammate table!
      const einKarem = await Village.findByPk(einKaremId);
      expect(einKarem).not.toBeNull();

      // The teammate record must remain intact!
      const [teammateRow] = await sequelize.query(`
        SELECT * FROM "mock_teammate_records" WHERE "village_id" = '${einKaremId}';
      `);
      expect(teammateRow).toHaveLength(1);
    } finally {
      await sequelize.query('DROP TABLE IF EXISTS "mock_teammate_records" CASCADE;');
    }
  });
});
