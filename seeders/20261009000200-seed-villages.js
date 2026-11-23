'use strict';

// Demonstration Seed Data for Palestinian Villages across Palestinian Central Bureau
// of Statistics (PCBS) Contemporary Governorates.
// Every village has a permanent fixed UUID, and each name within a village has a
// permanent, globally unique, deterministic UUID: 30000000-0000-4000-8000-<villageHex4><nameHex8>
const SAMPLE_VILLAGES = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    name_origin: 'من السريانية (عَرّابَا) وتعني البرية أو المنطقة الخصبة، وتشتهر بزراعة الزيتون والتاريخ العريق لقصور آل عبد الهادي.',
    governorate_id: '10000000-0000-4000-8000-000000000001', // Jenin Governorate
    names: [
      { id: '30000000-0000-4000-8000-000100000001', name: 'عرابة', language: 'ar', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000100000002', name: 'Arraba', language: 'en', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000100000003', name: 'Arrabah', language: 'en', type: 'TRANSLITERATION' },
      { id: '30000000-0000-4000-8000-000100000004', name: 'Arabbah', language: 'en', type: 'ALTERNATIVE' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    name_origin: 'نسبة إلى الشيخ ياسين الذي يوجد ضريحه ومقامه في القرية، وتتميز بتاريخها الوطني العريق في غرب القدس.',
    governorate_id: '10000000-0000-4000-8000-000000000009', // Jerusalem Governorate
    names: [
      { id: '30000000-0000-4000-8000-000200000001', name: 'دير ياسين', language: 'ar', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000200000002', name: 'Deir Yassin', language: 'en', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000200000003', name: 'Deir Yasin', language: 'en', type: 'TRANSLITERATION' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    name_origin: 'تعني نبع الكرم، وهي قرية تاريخية في محافظة القدس تشتهر بينابيعها وبساتين الزيتون والعنب.',
    governorate_id: '10000000-0000-4000-8000-000000000009', // Jerusalem Governorate
    names: [
      { id: '30000000-0000-4000-8000-000300000001', name: 'عين كارم', language: 'ar', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000300000002', name: 'Ein Karem', language: 'en', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000300000003', name: '‘Ayn Karim', language: 'en', type: 'TRANSLITERATION' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    name_origin: 'سماها هيرودس سبسطية تكريماً للإمبراطور الروماني أوغسطس (سيباستوس باليونانية)، وكانت تسمى السامرة قديماً.',
    governorate_id: '10000000-0000-4000-8000-000000000004', // Nablus Governorate
    names: [
      { id: '30000000-0000-4000-8000-000400000001', name: 'سبسطية', language: 'ar', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000400000002', name: 'Sebastia', language: 'en', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000400000003', name: 'السامرة', language: 'ar', type: 'HISTORICAL' },
      { id: '30000000-0000-4000-8000-000400000004', name: 'Samaria', language: 'en', type: 'HISTORICAL' },
      { id: '30000000-0000-4000-8000-000400000005', name: 'Sebaste', language: 'en', type: 'HISTORICAL' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000005',
    name_origin: 'اسم كنعاني قديم يعني شجرة الزيتون أو التوت، وتعد من أعرق قرى غرب طولكرم تشتهر بأراضيها الزراعية الخصبة.',
    governorate_id: '10000000-0000-4000-8000-000000000003', // Tulkarm Governorate
    names: [
      { id: '30000000-0000-4000-8000-000500000001', name: 'عتيل', language: 'ar', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000500000002', name: 'Attil', language: 'en', type: 'CURRENT' },
      { id: '30000000-0000-4000-8000-000500000003', name: '‘Attil', language: 'en', type: 'TRANSLITERATION' },
    ],
  },
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    // 1. Identify which demo villages already exist in the database
    const existingVillages = await queryInterface.sequelize.query(
      'SELECT id FROM "villages" WHERE id IN (:ids)',
      {
        replacements: { ids: SAMPLE_VILLAGES.map((v) => v.id) },
        type: queryInterface.sequelize.QueryTypes.SELECT,
      },
    );
    const existingVillageIds = new Set(existingVillages.map((row) => row.id));

    // Insert only missing villages
    const villagesToInsert = SAMPLE_VILLAGES.filter((v) => !existingVillageIds.has(v.id));
    if (villagesToInsert.length > 0) {
      const villageRows = villagesToInsert.map((v) => ({
        id: v.id,
        name_origin: v.name_origin,
        governorate_id: v.governorate_id,
        created_at: now,
        updated_at: now,
      }));
      await queryInterface.bulkInsert('villages', villageRows);
    }

    // 2. Identify existing names in the demo villages
    const allDemoNameIds = SAMPLE_VILLAGES.flatMap((v) => v.names.map((n) => n.id));
    const existingNames = await queryInterface.sequelize.query(
      'SELECT id, village_id, lower(name) as lower_name, language, type FROM "village_names" WHERE id IN (:ids) OR village_id IN (:villageIds)',
      {
        replacements: {
          ids: allDemoNameIds,
          villageIds: SAMPLE_VILLAGES.map((v) => v.id),
        },
        type: queryInterface.sequelize.QueryTypes.SELECT,
      },
    );

    const existingNameIds = new Set(existingNames.map((n) => n.id));
    // Track existing CURRENT names per village and language (e.g. "villageId:ar")
    const existingCurrentLanguageSet = new Set(
      existingNames
        .filter((n) => n.type === 'CURRENT')
        .map((n) => `${n.village_id}:${n.language}`),
    );
    // Track existing name signatures: village_id + lower(name) + language + type
    const existingNameSignatures = new Set(
      existingNames.map((n) => `${n.village_id}:${n.lower_name}:${n.language}:${n.type}`),
    );

    const namesToInsert = [];
    for (const v of SAMPLE_VILLAGES) {
      for (const n of v.names) {
        // If it's a CURRENT name and this village already has ANY CURRENT name for that language
        // (even if modified by a user), DO NOT insert/overwrite!
        if (n.type === 'CURRENT') {
          const currentKey = `${v.id}:${n.language}`;
          if (existingCurrentLanguageSet.has(currentKey)) {
            continue;
          }
        }

        const signature = `${v.id}:${n.name.toLowerCase()}:${n.language}:${n.type}`;
        if (!existingNameIds.has(n.id) && !existingNameSignatures.has(signature)) {
          namesToInsert.push({
            id: n.id,
            village_id: v.id,
            name: n.name,
            language: n.language,
            type: n.type,
            created_at: now,
            updated_at: now,
          });
        }
      }
    }

    if (namesToInsert.length > 0) {
      await queryInterface.bulkInsert('village_names', namesToInsert);
    }
  },

  async down(queryInterface) {
    const demoVillageIds = SAMPLE_VILLAGES.map((v) => v.id);

    // Build map of expected original seeded values for each demo name ID
    const demoNamesMap = new Map();
    for (const v of SAMPLE_VILLAGES) {
      for (const n of v.names) {
        demoNamesMap.set(n.id, {
          villageId: v.id,
          name: n.name,
          language: n.language,
          type: n.type,
        });
      }
    }

    // Execute rollback within a managed transaction to ensure atomic execution
    await queryInterface.sequelize.transaction(async (transaction) => {
      // 1. Fetch current database state for all names associated with demo villages
      const existingNamesInDemoVillages = await queryInterface.sequelize.query(
        'SELECT id, village_id, name, language, type FROM "village_names" WHERE village_id IN (:villageIds)',
        {
          replacements: { villageIds: demoVillageIds },
          type: queryInterface.sequelize.QueryTypes.SELECT,
          transaction,
        },
      );

      const villagesWithPreservedData = new Set();

      // Check for user-added or user-modified name records
      for (const row of existingNamesInDemoVillages) {
        const original = demoNamesMap.get(row.id);
        if (!original) {
          // User added a custom name with an independent ID
          villagesWithPreservedData.add(row.village_id);
        } else if (
          row.name !== original.name ||
          row.language !== original.language ||
          row.type !== original.type ||
          row.village_id !== original.villageId
        ) {
          // User modified an existing seeded name record
          villagesWithPreservedData.add(row.village_id);
        }
      }

      // 2. Discover any external tables with foreign keys referencing "villages" (e.g. population, geography, history)
      const foreignKeyTables = await queryInterface.sequelize.query(
        `SELECT DISTINCT
           tc.table_name,
           kcu.column_name
         FROM information_schema.table_constraints AS tc
         JOIN information_schema.key_column_usage AS kcu
           ON tc.constraint_name = kcu.constraint_name
           AND tc.table_schema = kcu.table_schema
         JOIN information_schema.constraint_column_usage AS ccu
           ON ccu.constraint_name = tc.constraint_name
           AND ccu.table_schema = tc.table_schema
         WHERE tc.constraint_type = 'FOREIGN KEY'
           AND ccu.table_name = 'villages'
           AND tc.table_name <> 'village_names';`,
        {
          type: queryInterface.sequelize.QueryTypes.SELECT,
          transaction,
        },
      );

      for (const fk of foreignKeyTables) {
        const referencingRecords = await queryInterface.sequelize.query(
          `SELECT DISTINCT "${fk.column_name}" AS village_id FROM "${fk.table_name}" WHERE "${fk.column_name}" IN (:villageIds);`,
          {
            replacements: { villageIds: demoVillageIds },
            type: queryInterface.sequelize.QueryTypes.SELECT,
            transaction,
          },
        );
        for (const rec of referencingRecords) {
          if (rec.village_id) {
            villagesWithPreservedData.add(rec.village_id);
          }
        }
      }

      // 3. Determine which demonstration villages are safe to delete BEFORE deleting any names
      // If a village contains any user data or external references, preserve the ENTIRE village and ALL its names.
      const safeVillagesToDelete = demoVillageIds.filter((id) => !villagesWithPreservedData.has(id));

      if (safeVillagesToDelete.length === 0) {
        // All demo villages have user or external data; nothing to delete safely
        return;
      }

      // 4. Collect names that belong ONLY to villages that are safe to delete AND match original demo names
      const namesToDelete = [];
      for (const row of existingNamesInDemoVillages) {
        if (safeVillagesToDelete.includes(row.village_id) && demoNamesMap.has(row.id)) {
          namesToDelete.push(row.id);
        }
      }

      // 5. Delete seeded names belonging exclusively to safe-to-delete villages
      if (namesToDelete.length > 0) {
        await queryInterface.bulkDelete(
          'village_names',
          { id: namesToDelete },
          { transaction },
        );
      }

      // 6. Delete only safe-to-delete demonstration villages
      await queryInterface.bulkDelete(
        'villages',
        { id: safeVillagesToDelete },
        { transaction },
      );
    });
  },
};
