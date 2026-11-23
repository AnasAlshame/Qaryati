'use strict';

// Demonstration Seed Data for Palestinian Villages across Palestinian Central Bureau
// of Statistics (PCBS) Contemporary Governorates.
// NOTE: Administrative affiliations reflect the contemporary PCBS governorate classifications
// established in the project's relational database.
const SAMPLE_VILLAGES = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    name_origin: 'من السريانية (عَرّابَا) وتعني البرية أو المنطقة الخصبة، وتشتهر بزراعة الزيتون والتاريخ العريق لقصور آل عبد الهادي.',
    governorate_id: '10000000-0000-4000-8000-000000000001', // Jenin Governorate
    names: [
      { name: 'عرابة', language: 'ar', type: 'CURRENT' },
      { name: 'Arraba', language: 'en', type: 'CURRENT' },
      { name: 'Arrabah', language: 'en', type: 'TRANSLITERATION' },
      { name: 'Arabbah', language: 'en', type: 'ALTERNATIVE' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    name_origin: 'نسبة إلى الشيخ ياسين الذي يوجد ضريحه ومقامه في القرية، وتتميز بتاريخها الوطني العريق في غرب القدس.',
    governorate_id: '10000000-0000-4000-8000-000000000009', // Jerusalem Governorate
    names: [
      { name: 'دير ياسين', language: 'ar', type: 'CURRENT' },
      { name: 'Deir Yassin', language: 'en', type: 'CURRENT' },
      { name: 'Deir Yasin', language: 'en', type: 'TRANSLITERATION' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    name_origin: 'تعني نبع الكرم، وهي قرية تاريخية في محافظة القدس تشتهر بينابيعها وبساتين الزيتون والعنب.',
    governorate_id: '10000000-0000-4000-8000-000000000009', // Jerusalem Governorate
    names: [
      { name: 'عين كارم', language: 'ar', type: 'CURRENT' },
      { name: 'Ein Karem', language: 'en', type: 'CURRENT' },
      { name: '‘Ayn Karim', language: 'en', type: 'TRANSLITERATION' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    name_origin: 'سماها هيرودس سبسطية تكريماً للإمبراطور الروماني أوغسطس (سيباستوس باليونانية)، وكانت تسمى السامرة قديماً.',
    governorate_id: '10000000-0000-4000-8000-000000000004', // Nablus Governorate
    names: [
      { name: 'سبسطية', language: 'ar', type: 'CURRENT' },
      { name: 'Sebastia', language: 'en', type: 'CURRENT' },
      { name: 'السامرة', language: 'ar', type: 'HISTORICAL' },
      { name: 'Samaria', language: 'en', type: 'HISTORICAL' },
      { name: 'Sebaste', language: 'en', type: 'HISTORICAL' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000005',
    name_origin: 'اسم كنعاني قديم يعني شجرة الزيتون أو التوت، وتعد من أعرق قرى غرب طولكرم تشتهر بأراضيها الزراعية الخصبة.',
    governorate_id: '10000000-0000-4000-8000-000000000003', // Tulkarm Governorate
    names: [
      { name: 'عتيل', language: 'ar', type: 'CURRENT' },
      { name: 'Attil', language: 'en', type: 'CURRENT' },
      { name: '‘Attil', language: 'en', type: 'TRANSLITERATION' },
    ],
  },
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    // Check if records already exist to ensure idempotency and avoid duplicate key errors
    const existing = await queryInterface.sequelize.query(
      'SELECT id FROM "villages" WHERE id IN (:ids)',
      {
        replacements: { ids: SAMPLE_VILLAGES.map((v) => v.id) },
        type: queryInterface.sequelize.QueryTypes.SELECT,
      },
    );
    const existingIds = new Set(existing.map((row) => row.id));

    const villagesToInsert = SAMPLE_VILLAGES.filter((v) => !existingIds.has(v.id));
    if (villagesToInsert.length > 0) {
      const villageRows = villagesToInsert.map((v) => ({
        id: v.id,
        name_origin: v.name_origin,
        governorate_id: v.governorate_id,
        created_at: now,
        updated_at: now,
      }));

      await queryInterface.bulkInsert('villages', villageRows);

      const nameRows = [];
      let nameIndex = 1;
      for (const v of villagesToInsert) {
        for (const n of v.names) {
          const hex = nameIndex.toString().padStart(12, '0');
          nameRows.push({
            id: `30000000-0000-4000-8000-${hex}`,
            village_id: v.id,
            name: n.name,
            language: n.language,
            type: n.type,
            created_at: now,
            updated_at: now,
          });
          nameIndex++;
        }
      }

      await queryInterface.bulkInsert('village_names', nameRows);
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('village_names', {
      village_id: SAMPLE_VILLAGES.map((v) => v.id),
    });
    await queryInterface.bulkDelete('villages', {
      id: SAMPLE_VILLAGES.map((v) => v.id),
    });
  },
};
