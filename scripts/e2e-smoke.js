/**
 * End-to-end release smoke test against a running deployment (no mocks).
 *
 *   BASE_URL=http://127.0.0.1:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/e2e-smoke.js
 *
 * The ADMIN must already exist (npm run admin:bootstrap). The script then:
 * - registers an editor and a viewer, and promotes the editor;
 * - exercises every module with real JWTs, checks authorization and the audit trail;
 * - calls the external geocoder (set SKIP_EXTERNAL=1 to skip that call).
 * It prints one line per check and exits non-zero on the first failure.
 */
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '') + '/api/v1';
const run = Date.now().toString(36);
let step = 0;

const call = async (method, path, { token, body } = {}) => {
  const response = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
};

const expectStatus = async (label, promise, expected) => {
  const result = await promise;
  step += 1;
  const ok = Array.isArray(expected) ? expected.includes(result.status) : result.status === expected;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${String(step).padStart(2, '0')} ${label} -> ${result.status}`);
  if (!ok) {
    console.log(JSON.stringify(result.body));
    process.exit(1);
  }
  return result.body?.data;
};

const check = (label, condition) => {
  step += 1;
  console.log(`${condition ? 'PASS' : 'FAIL'} ${String(step).padStart(2, '0')} ${label}`);
  if (!condition) process.exit(1);
};

(async () => {
  const password = `E2e-${run}-Passw0rd!`;
  const admin = await expectStatus('ADMIN logs in', call('POST', '/auth/login', {
    body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  }), 200);
  check('login token lifetime is 900 s and role ADMIN', admin.expiresIn === 900 && admin.user.role === 'ADMIN');
  const A = admin.accessToken;

  const editorUser = await expectStatus('editor self-registers (VIEWER)', call('POST', '/auth/register', { body: { email: `editor-${run}@example.test`, password } }), 201);
  await expectStatus('viewer self-registers', call('POST', '/auth/register', { body: { email: `viewer-${run}@example.test`, password } }), 201);
  await expectStatus('self-assigned role is rejected', call('POST', '/auth/register', { body: { email: `evil-${run}@example.test`, password, role: 'ADMIN' } }), 400);
  await expectStatus('ADMIN promotes editor', call('PATCH', `/users/${editorUser.id}`, { token: A, body: { role: 'EDITOR' } }), 200);
  const E = (await expectStatus('editor logs in', call('POST', '/auth/login', { body: { email: `editor-${run}@example.test`, password } }), 200)).accessToken;
  const V = (await expectStatus('viewer logs in', call('POST', '/auth/login', { body: { email: `viewer-${run}@example.test`, password } }), 200)).accessToken;

  const governorates = await expectStatus('public: list governorates', call('GET', '/governorates'), 200);
  check('16 seeded governorates', governorates.length >= 16);
  const governorateId = governorates.find((g) => g.nameEn === 'Ramallah and Al-Bireh').id;

  await expectStatus('anonymous write is 401', call('POST', '/villages', { body: {} }), 401);
  await expectStatus('viewer write is 403', call('POST', '/villages', { token: V, body: {} }), 403);

  const authority = await expectStatus('P1+: create local authority', call('POST', '/local-authorities', { token: E, body: { governorateId, nameAr: `بلدية ${run}`, authorityType: 'MUNICIPALITY' } }), 201);
  const village = await expectStatus('P1: create village with local authority', call('POST', '/villages', { token: E, body: { currentNameAr: `قرية ${run}`, currentNameEn: `Village ${run}`, governorateId, localAuthorityId: authority.id } }), 201);
  const V_ID = village.id;
  await expectStatus('P1: add historical name', call('POST', `/villages/${V_ID}/names`, { token: E, body: { name: `Old ${run}`, language: 'en', type: 'HISTORICAL' } }), 201);
  const found = await expectStatus('P1: search finds village by historical name', call('GET', `/villages?search=Old%20${run}`), 200);
  check('search result is the created village', found.some((v) => v.id === V_ID));

  await expectStatus('P2: save verified coordinates', call('PUT', `/geography/${V_ID}`, { token: E, body: { latitude: 31.9, longitude: 35.2, elevationMeters: 800 } }), 201);
  await expectStatus('P2: add nearby city', call('POST', `/nearby-places/${V_ID}`, { token: E, body: { name: 'Ramallah', type: 'CITY', distanceKm: 6.5 } }), 201);
  if (!process.env.SKIP_EXTERNAL) {
    const suggestions = await expectStatus('P2: external geocoder suggestions (Nominatim)', call('GET', `/geography/${V_ID}/suggestions?q=Birzeit&limit=1`, { token: E }), [200, 502, 503, 504]);
    console.log(`     suggestions: ${suggestions ? suggestions.suggestions.length : 'provider error (structured)'}`);
  }

  const source = await expectStatus('P3: create source', call('POST', '/sources', { token: E, body: { title: `Census ${run}`, reference: 'Village Statistics 1945' } }), 201);
  const record = await expectStatus('P3: add population estimate', call('POST', '/population', { token: E, body: { villageId: V_ID, sourceId: source.id, year: 1945, population: 1200 } }), 201);
  await expectStatus('P3: correct population estimate', call('PUT', `/population/${record.id}`, { token: E, body: { villageId: V_ID, sourceId: source.id, year: 1945, population: 1250 } }), 200);
  const series = await expectStatus('P3: public population history', call('GET', `/population/${V_ID}`), 200);
  check('history contains the corrected estimate with its source', series[0].population === 1250 && series[0].source.id === source.id);

  await expectStatus('P4: add timeline event', call('POST', '/history', { token: E, body: { entryType: 'EVENT', villageId: V_ID, title: 'Founding', startDate: { year: 1850 }, isApproximate: true, certainty: 'PROBABLE' } }), 201);
  await expectStatus('P4: add heritage item', call('POST', '/heritage', { token: E, body: { villageId: V_ID, category: 'CRAFT', name: 'Embroidery' } }), 201);
  await expectStatus('P4: add landmark', call('POST', '/landmarks', { token: E, body: { villageId: V_ID, type: 'SPRING', name: 'Ein spring', coordinates: { latitude: 31.91, longitude: 35.21 } } }), 201);

  await expectStatus('P5: add agricultural product', call('POST', `/villages/${V_ID}/agricultural-products`, { token: E, body: { nameAr: 'زيتون', nameEn: 'Olives' } }), 201);
  await expectStatus('P5: add economic activity', call('POST', `/economy/${V_ID}`, { token: E, body: { nameAr: 'تطريز', sector: 'CRAFTS' } }), 201);
  await expectStatus('P5: add facility', call('POST', '/facilities', { token: E, body: { villageId: V_ID, nameAr: 'مدرسة', category: 'EDUCATION' } }), 201);

  await expectStatus('editor cannot delete a village', call('DELETE', `/villages/${V_ID}`, { token: E }), 403);
  await expectStatus('editor cannot read the audit trail', call('GET', '/audit-logs', { token: E }), 403);
  const trail = await expectStatus('ADMIN reads the village audit trail', call('GET', `/audit-logs?villageId=${V_ID}&limit=100`, { token: A }), 200);
  const types = new Set(trail.map((entry) => entry.entityType));
  check(`audit covers all modules (${[...types].sort().join(', ')})`, ['Village', 'VillageName', 'Geography', 'NearbyPlace', 'PopulationRecord', 'HistoricalEvent', 'HeritageItem', 'Landmark', 'AgriculturalProduct', 'EconomicActivity', 'Facility'].every((t) => types.has(t)));
  check('every audit entry is attributed to the real editor', trail.every((entry) => entry.actorId === editorUser.id && entry.actorRole === 'EDITOR'));

  await expectStatus('ADMIN deletes the village (cascade)', call('DELETE', `/villages/${V_ID}`, { token: A }), 204);
  await expectStatus('village is gone', call('GET', `/villages/${V_ID}`), 404);
  const after = await expectStatus('audit trail survives deletion', call('GET', `/audit-logs?villageId=${V_ID}&action=DELETE&entityType=Village`, { token: A }), 200);
  check('village deletion attributed to ADMIN', after.length === 1 && after[0].actorRole === 'ADMIN');

  await expectStatus('ADMIN deactivates editor', call('PATCH', `/users/${editorUser.id}`, { token: A, body: { isActive: false } }), 200);
  await expectStatus("deactivated editor's existing token is rejected", call('POST', '/sources', { token: E, body: { title: 'x', reference: 'y' } }), 401);
  const spec = await call('GET', '/openapi.json');
  check('OpenAPI document served (3.1.0)', spec.status === 200 && spec.body.openapi === '3.1.0');
  console.log(`ALL ${step} CHECKS PASSED`);
})().catch((error) => {
  console.error('E2E aborted:', error.message);
  process.exit(1);
});
