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
    const demoNameIds = SAMPLE_VILLAGES.flatMap((v) => v.names.map((n) => n.id));

    // 1. Delete ONLY the names explicitly owned by the seeder (matching demo IDs)
    await queryInterface.bulkDelete('village_names', {
      id: demoNameIds,
    });

    // 2. Check if any demo village still has remaining names or associated records
    // (such as custom names, historical events, facilities, etc. added by users/teammates)
    const villagesWithOtherNames = await queryInterface.sequelize.query(
      'SELECT DISTINCT village_id FROM "village_names" WHERE village_id IN (:villageIds)',
      {
        replacements: { villageIds: demoVillageIds },
        type: queryInterface.sequelize.QueryTypes.SELECT,
      },
    );
    const retainedVillageIds = new Set(villagesWithOtherNames.map((r) => r.village_id));

    // 3. Only delete villages that do NOT contain any custom/user-added data
    const safeVillagesToDelete = demoVillageIds.filter((id) => !retainedVillageIds.has(id));

    if (safeVillagesToDelete.length > 0) {
      await queryInterface.bulkDelete('villages', {
        id: safeVillagesToDelete,
      });
    }
  },
};
