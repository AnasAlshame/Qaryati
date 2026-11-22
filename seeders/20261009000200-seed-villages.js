'use strict';

// Seed sample Palestinian villages across governorates with their current and historical names.
const SAMPLE_VILLAGES = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    name_origin: 'من الكلمة الآرامية والسريانية (صفرا) وتعني الصباح والجمال وعصفور الجليل.',
    governorate_id: '10000000-0000-4000-8000-000000000001', // Jenin
    names: [
      { name: 'صفورية', language: 'ar', type: 'CURRENT' },
      { name: 'Saffuriya', language: 'en', type: 'CURRENT' },
      { name: 'Sepphoris', language: 'en', type: 'HISTORICAL' },
      { name: 'Diocaesarea', language: 'en', type: 'HISTORICAL' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    name_origin: 'نسبة إلى الشيخ ياسين الذي يوجد ضريحه في جامع القرية القديم.',
    governorate_id: '10000000-0000-4000-8000-000000000009', // Jerusalem
    names: [
      { name: 'دير ياسين', language: 'ar', type: 'CURRENT' },
      { name: 'Deir Yassin', language: 'en', type: 'CURRENT' },
      { name: 'Deir Yasin', language: 'en', type: 'TRANSLITERATION' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    name_origin: 'تعني نبع الكرم، وهي قرية تاريخية تشتهر بينابيعها وبساتين الزيتون والعنب.',
    governorate_id: '10000000-0000-4000-8000-000000000009', // Jerusalem
    names: [
      { name: 'عين كارم', language: 'ar', type: 'CURRENT' },
      { name: 'Ein Karem', language: 'en', type: 'CURRENT' },
      { name: '‘Ayn Karim', language: 'en', type: 'TRANSLITERATION' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    name_origin: 'سماها هيرودس سبسطية تكريماً للإمبراطور الروماني أوغسطس، وكانت تسمى السامرة قديماً.',
    governorate_id: '10000000-0000-4000-8000-000000000004', // Nablus
    names: [
      { name: 'سبسطية', language: 'ar', type: 'CURRENT' },
      { name: 'Sebastia', language: 'en', type: 'CURRENT' },
      { name: 'السامرة', language: 'ar', type: 'HISTORICAL' },
      { name: 'Samaria', language: 'en', type: 'HISTORICAL' },
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000005',
    name_origin: 'اسم كنعاني قديم من مدينة دور الكنعانية، والطنطورة تعني التل أو القمة العالية.',
    governorate_id: '10000000-0000-4000-8000-000000000003', // Tulkarm
    names: [
      { name: 'الطنطورة', language: 'ar', type: 'CURRENT' },
      { name: 'Al-Tantura', language: 'en', type: 'CURRENT' },
      { name: 'دور الكنعانية', language: 'ar', type: 'HISTORICAL' },
      { name: 'Dora', language: 'en', type: 'HISTORICAL' },
    ],
  },
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    const villageRows = SAMPLE_VILLAGES.map((v) => ({
      id: v.id,
      name_origin: v.name_origin,
      governorate_id: v.governorate_id,
      created_at: now,
      updated_at: now,
    }));

    await queryInterface.bulkInsert('villages', villageRows);

    const nameRows = [];
    let nameIndex = 1;
    for (const v of SAMPLE_VILLAGES) {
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
