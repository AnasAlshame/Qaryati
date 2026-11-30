'use strict';

// Palestinian governorates based on the Palestinian Central Bureau of
// Statistics administrative classification. UUIDs are stable so development,
// test, and team environments reference the same records.
const GOVERNORATES = [
  ['10000000-0000-4000-8000-000000000001', 'جنين', 'Jenin'],
  ['10000000-0000-4000-8000-000000000002', 'طوباس والأغوار الشمالية', 'Tubas and the Northern Valleys'],
  ['10000000-0000-4000-8000-000000000003', 'طولكرم', 'Tulkarm'],
  ['10000000-0000-4000-8000-000000000004', 'نابلس', 'Nablus'],
  ['10000000-0000-4000-8000-000000000005', 'قلقيلية', 'Qalqiliya'],
  ['10000000-0000-4000-8000-000000000006', 'سلفيت', 'Salfit'],
  ['10000000-0000-4000-8000-000000000007', 'رام الله والبيرة', 'Ramallah and Al-Bireh'],
  ['10000000-0000-4000-8000-000000000008', 'أريحا والأغوار', 'Jericho and Al Aghwar'],
  ['10000000-0000-4000-8000-000000000009', 'القدس', 'Jerusalem'],
  ['10000000-0000-4000-8000-000000000010', 'بيت لحم', 'Bethlehem'],
  ['10000000-0000-4000-8000-000000000011', 'الخليل', 'Hebron'],
  ['10000000-0000-4000-8000-000000000012', 'شمال غزة', 'North Gaza'],
  ['10000000-0000-4000-8000-000000000013', 'غزة', 'Gaza'],
  ['10000000-0000-4000-8000-000000000014', 'دير البلح', 'Deir Al-Balah'],
  ['10000000-0000-4000-8000-000000000015', 'خان يونس', 'Khan Yunis'],
  ['10000000-0000-4000-8000-000000000016', 'رفح', 'Rafah'],
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'governorates',
      GOVERNORATES.map(([id, nameAr, nameEn]) => ({
        id,
        name_ar: nameAr,
        name_en: nameEn,
        created_at: now,
        updated_at: now,
      })),
      // Idempotent: rows that already exist (e.g. created by tests or an earlier run
      // without seeder bookkeeping) are left untouched instead of failing the seed.
      { ignoreDuplicates: true },
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('governorates', {
      id: GOVERNORATES.map(([id]) => id),
    });
  },
};

