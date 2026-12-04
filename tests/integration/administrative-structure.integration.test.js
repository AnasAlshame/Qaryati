/**
 * Administrative affiliation: governorates, local (municipal) authorities and the
 * village → local authority relationship, against real PostgreSQL with real JWTs.
 */
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const { app } = require('../../src/app');
const { sequelize, connectDatabase, disconnectDatabase } = require('../../src/config/database');
const { initializeModels, Governorate, AuditLog } = require('../../src/models');
const { createSession } = require('./helpers/auth-session');
const governorateSeeder = require('../../seeders/20261009000100-seed-governorates');

const API = '/api/v1';
const GOV_A = 'c0000000-0000-4000-8000-0000000000b1';
const GOV_B = 'c0000000-0000-4000-8000-0000000000b2';

describe('Administrative structure (governorates and local authorities)', () => {
  let editor;
  let viewer;

  const post = (path, body, auth = editor.auth) =>
    request(app).post(`${API}${path}`).set('Authorization', auth).send(body);
  const patch = (path, body, auth = editor.auth) =>
    request(app).patch(`${API}${path}`).set('Authorization', auth).send(body);

  const createAuthority = async (governorateId, nameAr, extra = {}) => {
    const response = await post('/local-authorities', {
      governorateId,
      nameAr,
      authorityType: 'VILLAGE_COUNCIL',
      ...extra,
    });
    expect(response.status).toBe(201);
    return response.body.data;
  };

  const createVillage = async (body) => {
    const response = await post('/villages', {
      currentNameAr: `قرية ${randomUUID().slice(0, 8)}`,
      governorateId: GOV_A,
      ...body,
    });
    return response;
  };

  beforeAll(async () => {
    initializeModels(sequelize);
    await connectDatabase();
    for (const [id, nameAr, nameEn] of [
      [GOV_A, 'محافظة أ للاختبار', 'Fixture Governorate A'],
      [GOV_B, 'محافظة ب للاختبار', 'Fixture Governorate B'],
    ]) {
      await Governorate.findOrCreate({ where: { id }, defaults: { id, nameAr, nameEn } });
    }
    editor = await createSession('EDITOR');
    viewer = await createSession('VIEWER');
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('lists governorates publicly so clients can discover their IDs', async () => {
    const response = await request(app).get(`${API}/governorates`).expect(200);

    expect(response.body.data).toEqual(
      expect.arrayContaining([{ id: GOV_A, nameAr: 'محافظة أ للاختبار', nameEn: 'Fixture Governorate A' }]),
    );
  });

  it('creates, reads, filters, updates and audits a local authority', async () => {
    const authority = await createAuthority(GOV_A, `بلدية ${randomUUID().slice(0, 6)}`, {
      nameEn: 'Fixture Municipality',
      authorityType: 'MUNICIPALITY',
    });

    const read = await request(app).get(`${API}/local-authorities/${authority.id}`).expect(200);
    expect(read.body.data).toMatchObject({ governorateId: GOV_A, authorityType: 'MUNICIPALITY' });

    const filtered = await request(app).get(`${API}/local-authorities?governorateId=${GOV_A}&limit=100`).expect(200);
    expect(filtered.body.data.map(({ id }) => id)).toContain(authority.id);
    expect(filtered.body.pagination).toMatchObject({ limit: 100 });

    const updated = await patch(`/local-authorities/${authority.id}`, { authorityType: 'LOCAL_COUNCIL' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.authorityType).toBe('LOCAL_COUNCIL');

    const audits = await AuditLog.findAll({ where: { entityId: authority.id }, order: [['createdAt', 'ASC']], raw: true });
    expect(audits.map(({ action }) => action)).toEqual(['CREATE', 'UPDATE']);
    expect(audits[1].changes).toEqual({
      before: { authorityType: 'MUNICIPALITY', updatedAt: expect.any(String) },
      after: { authorityType: 'LOCAL_COUNCIL', updatedAt: expect.any(String) },
    });
    for (const audit of audits) expect(audit.actorId).toBe(editor.user.id);
  });

  it('rejects duplicate names within a governorate (case- and space-insensitive) but allows them elsewhere', async () => {
    const name = `مجلس ${randomUUID().slice(0, 6)}`;
    await createAuthority(GOV_A, name);

    const duplicate = await post('/local-authorities', { governorateId: GOV_A, nameAr: ` ${name} `, authorityType: 'MUNICIPALITY' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('LOCAL_AUTHORITY_ALREADY_EXISTS');

    await createAuthority(GOV_B, name);
  });

  it('validates input and refuses to move an authority to another governorate', async () => {
    const authority = await createAuthority(GOV_A, `مجلس ${randomUUID().slice(0, 6)}`);

    const badType = await post('/local-authorities', { governorateId: GOV_A, nameAr: 'مجلس', authorityType: 'KINGDOM' });
    const noArabic = await post('/local-authorities', { governorateId: GOV_A, nameAr: 'Council', authorityType: 'MUNICIPALITY' });
    const moved = await patch(`/local-authorities/${authority.id}`, { governorateId: GOV_B });
    const missingGovernorate = await post('/local-authorities', { governorateId: randomUUID(), nameAr: 'مجلس جديد', authorityType: 'MUNICIPALITY' });

    expect([badType.status, noArabic.status, moved.status]).toEqual([400, 400, 400]);
    expect(missingGovernorate.status).toBe(404);
    expect(missingGovernorate.body.error.code).toBe('GOVERNORATE_NOT_FOUND');
  });

  it('links villages to an authority in the same governorate and rejects cross-governorate links', async () => {
    const authorityA = await createAuthority(GOV_A, `مجلس ${randomUUID().slice(0, 6)}`);
    const authorityB = await createAuthority(GOV_B, `مجلس ${randomUUID().slice(0, 6)}`);

    const linked = await createVillage({ localAuthorityId: authorityA.id });
    expect(linked.status).toBe(201);
    expect(linked.body.data.localAuthority).toEqual({
      id: authorityA.id,
      nameAr: authorityA.nameAr,
      nameEn: null,
      authorityType: 'VILLAGE_COUNCIL',
    });

    const mismatch = await createVillage({ localAuthorityId: authorityB.id });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error.code).toBe('LOCAL_AUTHORITY_GOVERNORATE_MISMATCH');

    // Moving the village to another governorate while it keeps its old authority is rejected...
    const moveOnly = await patch(`/villages/${linked.body.data.id}`, { governorateId: GOV_B });
    expect(moveOnly.status).toBe(400);
    // ...but moving it together with a matching authority succeeds.
    const moveWithAuthority = await patch(`/villages/${linked.body.data.id}`, {
      governorateId: GOV_B,
      localAuthorityId: authorityB.id,
    });
    expect(moveWithAuthority.status).toBe(200);
    expect(moveWithAuthority.body.data.localAuthority.id).toBe(authorityB.id);

    const filtered = await request(app).get(`${API}/villages?localAuthorityId=${authorityB.id}`).expect(200);
    expect(filtered.body.data.map(({ id }) => id)).toEqual([linked.body.data.id]);

    const unlinked = await patch(`/villages/${linked.body.data.id}`, { localAuthorityId: null });
    expect(unlinked.body.data.localAuthority).toBeNull();
  });

  it('enforces same-governorate links in PostgreSQL itself, not only in the service', async () => {
    const authorityB = await createAuthority(GOV_B, `مجلس ${randomUUID().slice(0, 6)}`);
    const village = (await createVillage({})).body.data;

    await expect(
      sequelize.query('UPDATE villages SET local_authority_id = :authority WHERE id = :village', {
        replacements: { authority: authorityB.id, village: village.id },
      }),
    ).rejects.toMatchObject({ name: 'SequelizeForeignKeyConstraintError' });
  });

  it('keeps villages when their authority is deleted and only clears the link', async () => {
    const authority = await createAuthority(GOV_A, `مجلس ${randomUUID().slice(0, 6)}`);
    const village = (await createVillage({ localAuthorityId: authority.id })).body.data;

    await request(app)
      .delete(`${API}/local-authorities/${authority.id}`)
      .set('Authorization', editor.auth)
      .expect(204);

    const after = await request(app).get(`${API}/villages/${village.id}`).expect(200);
    expect(after.body.data.localAuthority).toBeNull();
    expect(after.body.data.governorate.id).toBe(GOV_A);
    const audit = await AuditLog.findOne({ where: { entityId: authority.id, action: 'DELETE' }, raw: true });
    expect(audit.changes.before).toMatchObject({ unlinkedVillages: 1 });
  });

  it('requires EDITOR for writes and keeps reads public', async () => {
    const anon = await request(app).post(`${API}/local-authorities`).send({});
    const asViewer = await post('/local-authorities', {}, viewer.auth);

    expect([anon.status, asViewer.status]).toEqual([401, 403]);
    await request(app).get(`${API}/local-authorities`).expect(200);
  });

  it('re-runs the governorate seeder without failing when rows already exist', async () => {
    await expect(governorateSeeder.up(sequelize.getQueryInterface(), sequelize.constructor)).resolves.not.toThrow();
    await expect(governorateSeeder.up(sequelize.getQueryInterface(), sequelize.constructor)).resolves.not.toThrow();
    // Rows may already exist under other IDs (e.g. test fixtures reusing official names);
    // the seeder must neither fail nor create duplicates: each official governorate
    // exists exactly once by name.
    const [rows] = await sequelize.query(
      `SELECT name_en, count(*)::int AS n FROM governorates
       WHERE name_en IN ('Jenin','Tubas and the Northern Valleys','Tulkarm','Nablus','Qalqiliya','Salfit',
         'Ramallah and Al-Bireh','Jericho and Al Aghwar','Jerusalem','Bethlehem','Hebron','North Gaza',
         'Gaza','Deir Al-Balah','Khan Yunis','Rafah')
       GROUP BY name_en`,
    );
    expect(rows).toHaveLength(16);
    expect(rows.every(({ n }) => n === 1)).toBe(true);
  });
});
