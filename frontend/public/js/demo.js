import { api } from './api.js';
import { add, clear, confirmDialog, fill, h, openModal } from './ui.js';

const DEMO_NOTE = 'بيانات تجريبية للاختبار فقط — Demo data for testing only';

/**
 * Fills one village with clearly labelled, illustrative records by calling the real
 * API as the signed-in EDITOR/ADMIN. Every write is validated and audited by the
 * backend. Records that already exist (409) are skipped.
 */
export const addDemoData = async (village) => {
  const ok = await confirmDialog(
    'Add demo data?',
    'This creates illustrative records in every module for this village (population, history, heritage, landmarks, economy, facilities) through the API. Values are labelled as demo data and are not real statistics.',
    'Add demo data',
  );
  if (!ok) return false;

  const log = h('ul', { class: 'list-plain' });
  const ref = openModal({ title: 'Adding demo data…', body: log });
  const step = async (label, fn) => {
    const item = h('li', {}, `⏳ ${label}`);
    add(log, item);
    try {
      const result = await fn();
      fill(item, result === 'skip' ? `↷ ${label} — already present` : `✓ ${label}`);
    } catch (error) {
      fill(item, error.status === 409 ? `↷ ${label} — already exists (409)` : `✕ ${label} — ${error.code}: ${error.message}`);
    }
  };
  const id = village.id;

  let sourceId;
  await step('Demo source', async () => {
    const existing = (await api.get('/sources', { search: 'Demo source', limit: 1 })).data[0];
    sourceId = existing?.id ?? (await api.post('/sources', { title: 'Demo source — illustrative values (Qaryati test console)', reference: 'Not a real citation; created for testing' })).data.id;
    return existing ? 'skip' : undefined;
  });
  for (const [year, population] of [[1997, 1800], [2007, 2400], [2017, 3100]]) {
    await step(`Population ${year}`, () => api.post('/population', { villageId: id, sourceId, year, population }));
  }
  // Location is deliberately not filled automatically: geocoder results must be checked
  // by a person (e.g. "دير ياسين" also matches a street in Gaza). Use Geography → Find coordinates.
  if (village.governorate) {
    await step('Nearby city', () => api.post(`/nearby-places/${id}`, { name: village.governorate.nameEn, type: 'CITY', distanceKm: null }));
  }
  await step('Historical overview', async () => {
    const history = (await api.get(`/history/${id}`)).data;
    if (history.overview) return 'skip';
    return api.post('/history', {
      entryType: 'OVERVIEW',
      villageId: id,
      baseRevision: null,
      summary: `نبذة تاريخية تجريبية عن ${village.currentNameAr} لأغراض اختبار الواجهة. ${DEMO_NOTE}`,
      sources: [{ title: 'Demo source — illustrative', note: 'Replace with a real reference' }],
    });
  });
  await step('Timeline event (year only)', () =>
    api.post('/history', { entryType: 'EVENT', villageId: id, title: 'حدث تجريبي — Demo event', startDate: { year: 1945 }, isApproximate: true, certainty: 'PROBABLE', description: DEMO_NOTE }),
  );
  await step('Timeline event (disputed, full date)', () =>
    api.post('/history', { entryType: 'EVENT', villageId: id, title: 'رواية متنازع عليها — Disputed demo account', startDate: { year: 1950, month: 6, day: 1 }, certainty: 'DISPUTED', description: DEMO_NOTE }),
  );
  await step('Heritage: food', () => api.post('/heritage', { villageId: id, category: 'FOOD', name: 'المسخن', description: DEMO_NOTE }));
  await step('Heritage: craft', () => api.post('/heritage', { villageId: id, category: 'CRAFT', name: 'التطريز الفلسطيني', description: DEMO_NOTE }));
  await step('Landmark: spring', () => api.post('/landmarks', { villageId: id, type: 'SPRING', name: 'عين البلد (مثال)', description: DEMO_NOTE }));
  await step('Agricultural product', () => api.post(`/villages/${id}/agricultural-products`, { nameAr: 'زيتون', nameEn: 'Olives', description: DEMO_NOTE }));
  await step('Economic activity', () => api.post(`/economy/${id}`, { nameAr: 'زراعة الزيتون وعصره', nameEn: 'Olive farming and pressing', sector: 'AGRICULTURE', description: DEMO_NOTE }));
  await step('Facility', () => api.post('/facilities', { villageId: id, nameAr: 'مدرسة البلدة (مثال)', nameEn: 'Village school (demo)', category: 'EDUCATION', description: DEMO_NOTE }));

  add(log, 
    h('li', {}, 'ℹ Location is not set automatically. Use Geography → “Find coordinates” and choose the correct result yourself.'),
    h('li', {}, h('strong', {}, 'Done. Close this window to see the results.')),
  );
  await new Promise((resolve) => ref.el.addEventListener('close', resolve, { once: true }));
  return true;
};
