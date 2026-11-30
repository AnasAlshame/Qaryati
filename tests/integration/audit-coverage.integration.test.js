/**
 * System-wide audit trail: every important mutation in every module records the
 * authenticated actor, the action, the entity and the change, atomically with
 * the change itself. Real PostgreSQL, real JWTs.
 */
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const { app } = require('../../src/app');
const { sequelize, connectDatabase, disconnectDatabase } = require('../../src/config/database');
const { initializeModels, AuditLog, Governorate } = require('../../src/models');
const { auditService } = require('../../src/services/audit.service');
const { createSession } = require('./helpers/auth-session');

const API = '/api/v1';
const GOVERNORATE_ID = 'c0000000-0000-4000-8000-0000000000d1';

describe('System-wide audit coverage', () => {
  let editor;
  let admin;
  let viewer;
  let villageId;

  const call = (method, path, body, auth = editor.auth) => {
    const req = request(app)[method](`${API}${path}`).set('Authorization', auth);
    return body === undefined ? req : req.send(body);
  };
  const auditsFor = (entityId) =>
    AuditLog.findAll({ where: { entityId }, order: [['createdAt', 'ASC'], ['id', 'ASC']], raw: true });

  beforeAll(async () => {
    initializeModels(sequelize);
    await connectDatabase();
    await Governorate.findOrCreate({
      where: { id: GOVERNORATE_ID },
      defaults: { id: GOVERNORATE_ID, nameAr: 'محافظة التدقيق الشامل', nameEn: 'Fixture Audit Coverage' },
    });
    editor = await createSession('EDITOR');
    admin = await createSession('ADMIN');
    viewer = await createSession('VIEWER');
  });

  beforeEach(async () => {
    const response = await call('post', '/villages', {
      currentNameAr: `قرية تدقيق ${randomUUID().slice(0, 8)}`,
      governorateId: GOVERNORATE_ID,
    });
    expect(response.status).toBe(201);
    villageId = response.body.data.id;
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await disconnectDatabase();
  });

  const expectTrail = async (entityId, entityType, actions, actor = editor) => {
    const audits = await auditsFor(entityId);
    expect(audits.map((a) => [a.entityType, a.action])).toEqual(actions.map((action) => [entityType, action]));
    for (const audit of audits) {
      expect(audit).toMatchObject({ actorId: actor.user.id, actorRole: actor === admin ? 'ADMIN' : 'EDITOR' });
      expect(audit.createdAt).toBeInstanceOf(Date);
    }
    return audits;
  };

  it('audits the Village Core lifecycle: village, names and deletion', async () => {
    await call('patch', `/villages/${villageId}`, { nameOrigin: 'Documented origin' }).expect(200);
    const name = (await call('post', `/villages/${villageId}/names`, { name: 'Old Name', language: 'en', type: 'HISTORICAL' }).expect(201)).body.data;
    await call('patch', `/villages/${villageId}/names/${name.id}`, { name: 'Older Name' }).expect(200);
    await call('delete', `/villages/${villageId}/names/${name.id}`).expect(204);

    const villageTrail = await expectTrail(villageId, 'Village', ['CREATE', 'UPDATE']);
    expect(villageTrail[1].changes).toEqual({
      before: { nameOrigin: null },
      after: { nameOrigin: 'Documented origin' },
    });
    const nameTrail = await expectTrail(name.id, 'VillageName', ['CREATE', 'UPDATE', 'DELETE']);
    expect(nameTrail[1].changes.after).toMatchObject({ name: 'Older Name' });
    expect(nameTrail.every((a) => a.villageId === villageId)).toBe(true);

    await call('delete', `/villages/${villageId}`, undefined, admin.auth).expect(204);
    const deletion = (await auditsFor(villageId)).at(-1);
    expect(deletion).toMatchObject({ action: 'DELETE', actorId: admin.user.id, actorRole: 'ADMIN' });
    expect(deletion.changes.before).toMatchObject({ governorateId: GOVERNORATE_ID });
  });

  it('records exactly which dependent rows a cascading village deletion removed', async () => {
    const source = (await call('post', '/sources', { title: `Cascade ${randomUUID()}`, reference: 'r' }).expect(201)).body.data;
    await call('post', `/villages/${villageId}/names`, { name: 'Cascade Alias', language: 'en', type: 'ALTERNATIVE' }).expect(201);
    await call('put', `/geography/${villageId}`, { latitude: 32, longitude: 35 }).expect(201);
    await call('post', '/population', { villageId, sourceId: source.id, year: 1922, population: 500 }).expect(201);
    await call('post', '/population', { villageId, sourceId: source.id, year: 1931, population: 600 }).expect(201);
    await call('post', '/heritage', { villageId, category: 'FOOD', name: 'Cascade dish' }).expect(201);
    await call('post', '/facilities', { villageId, nameAr: 'مدرسة', category: 'EDUCATION' }).expect(201);

    await call('delete', `/villages/${villageId}`, undefined, admin.auth).expect(204);

    const deletion = await AuditLog.findOne({ where: { entityId: villageId, action: 'DELETE' }, raw: true });
    expect(deletion).toMatchObject({ actorId: admin.user.id, actorRole: 'ADMIN' });
    expect(deletion.changes.before.cascaded).toEqual({
      villageNames: 2,
      geographies: 1,
      nearbyPlaces: 0,
      populationRecords: 2,
      historicalOverviews: 0,
      historicalEvents: 0,
      heritageItems: 1,
      landmarks: 0,
      agriculturalProducts: 0,
      economicActivities: 0,
      facilities: 1,
      unlinkedNearbyReferences: 0,
    });
    // The children are really gone, and their own audit entries survive.
    const [[{ n }]] = await sequelize.query('SELECT count(*)::int AS n FROM population_records WHERE village_id = :villageId', { replacements: { villageId } });
    expect(n).toBe(0);
    expect(await AuditLog.count({ where: { villageId, entityType: 'PopulationRecord' } })).toBe(2);
  });

  it('audits geography and nearby places with provenance', async () => {
    await call('put', `/geography/${villageId}`, { latitude: 31.9, longitude: 35.2 }).expect(201);
    await call('put', `/geography/${villageId}`, { latitude: 31.95, longitude: 35.2, elevationMeters: 800 }).expect(200);
    const geoAudits = await AuditLog.findAll({ where: { villageId, entityType: 'Geography' }, order: [['createdAt', 'ASC']], raw: true });
    expect(geoAudits.map((a) => a.action)).toEqual(['CREATE', 'UPDATE']);
    expect(geoAudits[0].changes.after).toMatchObject({ coordinatesSource: 'MANUAL', latitude: 31.9 });
    expect(geoAudits[1].changes).toEqual({
      before: { latitude: 31.9, elevationMeters: null },
      after: { latitude: 31.95, elevationMeters: 800 },
    });

    const place = (await call('post', `/nearby-places/${villageId}`, { name: 'Fixture City', type: 'CITY', distanceKm: 3 }).expect(201)).body.data;
    await call('patch', `/nearby-places/${villageId}/${place.id}`, { distanceKm: 4 }).expect(200);
    await call('delete', `/nearby-places/${villageId}/${place.id}`).expect(204);
    await expectTrail(place.id, 'NearbyPlace', ['CREATE', 'UPDATE', 'DELETE']);
  });

  it('audits sources and population estimates, keeping the citation linked', async () => {
    const source = (await call('post', '/sources', { title: `Audit census ${randomUUID()}`, reference: 'Archive box 7' }).expect(201)).body.data;
    await expectTrail(source.id, 'Source', ['CREATE']);

    const record = (await call('post', '/population', { villageId, sourceId: source.id, year: 1945, population: 900 }).expect(201)).body.data;
    await call('put', `/population/${record.id}`, { villageId, sourceId: source.id, year: 1945, population: 950 }).expect(200);
    await call('delete', `/population/${record.id}`).expect(204);
    const trail = await expectTrail(record.id, 'PopulationRecord', ['CREATE', 'UPDATE', 'DELETE']);
    expect(trail[0].changes.after).toEqual({ villageId, sourceId: source.id, year: 1945, population: 900 });
    expect(trail[1].changes).toEqual({ before: { population: 900 }, after: { population: 950 } });
  });

  it('audits agriculture, economy and facilities', async () => {
    const product = (await call('post', `/villages/${villageId}/agricultural-products`, { nameAr: 'زيتون' }).expect(201)).body.data;
    await call('patch', `/villages/${villageId}/agricultural-products/${product.id}`, { nameEn: 'Olives' }).expect(200);
    await call('delete', `/villages/${villageId}/agricultural-products/${product.id}`).expect(204);
    await expectTrail(product.id, 'AgriculturalProduct', ['CREATE', 'UPDATE', 'DELETE']);

    const activity = (await call('post', `/economy/${villageId}`, { nameAr: 'تطريز', sector: 'CRAFTS' }).expect(201)).body.data;
    await call('patch', `/economy/${villageId}/${activity.id}`, { sector: 'INDUSTRY' }).expect(200);
    await call('delete', `/economy/${villageId}/${activity.id}`).expect(204);
    await expectTrail(activity.id, 'EconomicActivity', ['CREATE', 'UPDATE', 'DELETE']);

    const facility = (await call('post', '/facilities', { villageId, nameAr: 'مدرسة', category: 'EDUCATION' }).expect(201)).body.data;
    await call('patch', `/facilities/${facility.id}`, { nameEn: 'School' }).expect(200);
    await call('delete', `/facilities/${facility.id}`).expect(204);
    await expectTrail(facility.id, 'Facility', ['CREATE', 'UPDATE', 'DELETE']);
  });

  it.each([
    ['source', 'Source', () => ['post', '/sources', { title: `Rollback ${randomUUID()}`, reference: 'r' }], 'sources'],
    ['facility', 'Facility', () => ['post', '/facilities', { villageId, nameAr: 'مركز', category: 'HEALTHCARE' }], 'facilities'],
    ['nearby place', 'NearbyPlace', () => ['post', `/nearby-places/${villageId}`, { name: `Rollback ${randomUUID()}`, type: 'OTHER' }], 'nearby_places'],
    ['village update', 'Village', () => ['patch', `/villages/${villageId}`, { nameOrigin: 'Must not persist' }], null],
  ])('rolls back the %s when its audit entry cannot be written', async (_label, entityType, buildRequest, table) => {
    const countBefore = table ? (await sequelize.query(`SELECT count(*)::int AS n FROM "${table}"`))[0][0].n : null;
    const auditsBefore = await AuditLog.count();
    jest.spyOn(auditService, 'record').mockRejectedValueOnce(new Error('simulated audit storage failure'));

    const [method, path, body] = buildRequest();
    const response = await call(method, path, body);

    expect(response.status).toBe(500);
    expect(response.body.error).toEqual({ code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred' });
    expect(await AuditLog.count()).toBe(auditsBefore);
    if (table) {
      expect((await sequelize.query(`SELECT count(*)::int AS n FROM "${table}"`))[0][0].n).toBe(countBefore);
    } else {
      const village = await request(app).get(`${API}/villages/${villageId}`).expect(200);
      expect(village.body.data.nameOrigin).toBeNull();
    }
    expect(entityType).toBeTruthy();
  });

  it('rejects client-supplied actor fields everywhere it matters', async () => {
    const spoofs = await Promise.all([
      call('post', '/sources', { title: 'Spoof', reference: 'x', actorId: admin.user.id }),
      call('post', '/facilities', { villageId, nameAr: 'مركز', category: 'HEALTHCARE', createdBy: admin.user.id }),
      call('patch', `/villages/${villageId}`, { nameOrigin: 'x', actorRole: 'ADMIN' }),
    ]);
    expect(spoofs.map((r) => r.status)).toEqual([400, 400, 400]);
  });

  it('makes the audit trail append-only at the database level', async () => {
    const [row] = await auditsFor(villageId);

    await expect(sequelize.query('UPDATE audit_logs SET actor_id = :x WHERE id = :id', { replacements: { x: 'attacker', id: row.id } }))
      .rejects.toThrow(/append-only/);
    await expect(sequelize.query('DELETE FROM audit_logs WHERE id = :id', { replacements: { id: row.id } }))
      .rejects.toThrow(/append-only/);
    expect((await auditsFor(villageId))[0].actorId).toBe(editor.user.id);
  });

  it('exposes the trail read-only to ADMINs with filters', async () => {
    await call('patch', `/villages/${villageId}`, { nameOrigin: 'Filter me' }).expect(200);

    const response = await request(app)
      .get(`${API}/audit-logs?villageId=${villageId}&entityType=Village&action=UPDATE`)
      .set('Authorization', admin.auth)
      .expect(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({ entityId: villageId, actorId: editor.user.id });
    expect(response.body.pagination.totalItems).toBe(1);

    const denied = await Promise.all([
      request(app).get(`${API}/audit-logs`).set('Authorization', editor.auth),
      request(app).get(`${API}/audit-logs`).set('Authorization', viewer.auth),
      request(app).get(`${API}/audit-logs`),
      request(app).post(`${API}/audit-logs`).set('Authorization', admin.auth).send({}),
      request(app).delete(`${API}/audit-logs`).set('Authorization', admin.auth),
    ]);
    expect(denied.map((r) => r.status)).toEqual([403, 403, 401, 404, 404]);
  });
});
