const request = require('supertest');
const { createSession } = require('./helpers/auth-session');
// Real users in the test database, created in beforeAll; requests carry genuine signed JWTs.
let editor;
let admin;
let viewer;
const { app } = require('../../src/app');
const {
  sequelize,
  connectDatabase,
  disconnectDatabase,
} = require('../../src/config/database');
const {
  initializeModels,
  Governorate,
} = require('../../src/models');

const governorateOneId = '22222222-2222-4222-8222-222222222222';
const governorateTwoId = '44444444-4444-4444-8444-444444444444';

const createVillage = async (overrides = {}) => {
  const response = await request(app)
    .post('/api/v1/villages')
    .set('Authorization', editor.auth)
    .send({
      currentNameAr: 'بيرزيت',
      currentNameEn: 'Birzeit',
      governorateId: governorateOneId,
      ...overrides,
    });

  expect(response.status).toBe(201);
  return response.body.data;
};

describe('Village Core integration', () => {
  beforeAll(async () => {
    initializeModels(sequelize);
    await connectDatabase();
  });

  beforeAll(async () => {
    editor = await createSession('EDITOR');
    admin = await createSession('ADMIN');
    viewer = await createSession('VIEWER');
  });

  beforeEach(async () => {
    await sequelize.query(
      'TRUNCATE TABLE "village_names", "villages", "governorates" CASCADE',
    );
    await Governorate.bulkCreate([
      {
        id: governorateOneId,
        nameAr: 'محافظة رام الله والبيرة',
        nameEn: 'Ramallah and Al-Bireh',
      },
      {
        id: governorateTwoId,
        nameAr: 'محافظة نابلس',
        nameEn: 'Nablus',
      },
    ]);
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('creates a village successfully', async () => {
    const response = await request(app).post('/api/v1/villages').set('Authorization', editor.auth).send({
      currentNameAr: 'بيرزيت',
      currentNameEn: 'Birzeit',
      nameOrigin: 'اسم كنعاني قديم',
      governorateId: governorateOneId,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        currentNameAr: 'بيرزيت',
        currentNameEn: 'Birzeit',
        nameOrigin: 'اسم كنعاني قديم',
        governorate: { id: governorateOneId },
      },
    });
  });

  it('returns validation errors for invalid create requests', async () => {
    const response = await request(app).post('/api/v1/villages').set('Authorization', editor.auth).send({
      currentNameAr: 'Birzeit',
      governorateId: 'not-a-uuid',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(expect.any(Array));
  });

  it('gets an existing village', async () => {
    const village = await createVillage();

    const response = await request(app).get(`/api/v1/villages/${village.id}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: village.id,
      currentNameAr: 'بيرزيت',
      currentNameEn: 'Birzeit',
    });
  });

  it('returns VILLAGE_NOT_FOUND', async () => {
    const response = await request(app).get(
      '/api/v1/villages/99999999-9999-4999-8999-999999999999',
    );

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('VILLAGE_NOT_FOUND');
  });

  it('updates a village partially', async () => {
    const village = await createVillage();

    const response = await request(app)
      .patch(`/api/v1/villages/${village.id}`)
      .set('Authorization', editor.auth)
      .send({ currentNameEn: 'Bir Zayt', nameOrigin: 'Updated origin' });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: village.id,
      currentNameEn: 'Bir Zayt',
      nameOrigin: 'Updated origin',
    });
  });

  it('deletes a village', async () => {
    const village = await createVillage();

    const deleted = await request(app).delete(`/api/v1/villages/${village.id}`).set('Authorization', admin.auth);
    const fetched = await request(app).get(`/api/v1/villages/${village.id}`);

    expect(deleted.status).toBe(204);
    expect(fetched.status).toBe(404);
  });

  it('lists villages with pagination', async () => {
    await createVillage({ currentNameAr: 'بيرزيت', currentNameEn: 'Birzeit' });
    await createVillage({ currentNameAr: 'أبو قش', currentNameEn: 'Abu Qash' });
    await createVillage({ currentNameAr: 'عين سينيا', currentNameEn: 'Ein Sinia' });

    const response = await request(app).get('/api/v1/villages?page=2&limit=2');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.pagination).toEqual({
      page: 2,
      limit: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it('filters villages by governorate', async () => {
    await createVillage({ currentNameAr: 'بيرزيت' });
    await createVillage({
      currentNameAr: 'سبسطية',
      currentNameEn: 'Sebastia',
      governorateId: governorateTwoId,
    });

    const response = await request(app).get('/api/v1/villages').query({
      governorateId: governorateTwoId,
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].currentNameAr).toBe('سبسطية');
  });

  it('sorts using whitelisted fields and directions', async () => {
    await createVillage({ currentNameAr: 'بيرزيت' });
    await createVillage({ currentNameAr: 'أبو قش', currentNameEn: 'Abu Qash' });
    await createVillage({ currentNameAr: 'عين سينيا', currentNameEn: 'Ein Sinia' });

    const ascending = await request(app).get(
      '/api/v1/villages?sort=name&order=asc',
    );
    const descending = await request(app).get(
      '/api/v1/villages?sort=name&order=desc',
    );
    const ascIds = ascending.body.data.map((village) => village.id);
    const descIds = descending.body.data.map((village) => village.id);

    expect(ascending.status).toBe(200);
    expect(descending.status).toBe(200);
    expect(descIds).toEqual([...ascIds].reverse());
  });

  it.each([
    ['Arabic current name', 'بيرز', 'بيرزيت'],
    ['English current name', 'birz', 'بيرزيت'],
  ])('searches by %s', async (_label, search, expectedName) => {
    await createVillage();
    await createVillage({ currentNameAr: 'سبسطية', currentNameEn: 'Sebastia' });

    const response = await request(app)
      .get('/api/v1/villages')
      .query({ search });

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].currentNameAr).toBe(expectedName);
  });

  it.each([
    ['ALTERNATIVE', 'Bir Zeit'],
    ['HISTORICAL', 'Berzethe'],
    ['TRANSLITERATION', 'Bir Zayt'],
    ['FORMER', 'Old Birzeit Settlement'],
  ])('searches by %s names', async (type, name) => {
    const village = await createVillage();
    const addedName = await request(app)
      .post(`/api/v1/villages/${village.id}/names`)
      .set('Authorization', editor.auth)
      .send({ name, language: 'en', type });
    expect(addedName.status).toBe(201);

    const response = await request(app)
      .get('/api/v1/villages')
      .query({ search: name.toLowerCase() });

    expect(response.status).toBe(200);
    expect(response.body.data.map((entry) => entry.id)).toContain(village.id);
  });

  it('searches by FORMER name with governorate filtering, pagination, and no duplicate villages when multiple names match', async () => {
    const village = await createVillage({
      currentNameAr: 'قرية نموذجية',
      currentNameEn: 'Sample Village',
      governorateId: governorateOneId,
    });

    // Add a FORMER name
    await request(app)
      .post(`/api/v1/villages/${village.id}/names`)
      .set('Authorization', editor.auth)
      .send({ name: 'الاسم القديم البائد', language: 'ar', type: 'FORMER' });

    // Add another name that also shares a common substring
    await request(app)
      .post(`/api/v1/villages/${village.id}/names`)
      .set('Authorization', editor.auth)
      .send({ name: 'الاسم البديل القديم', language: 'ar', type: 'ALTERNATIVE' });

    // Search for 'القديم' with governorate filter
    const response = await request(app)
      .get('/api/v1/villages')
      .query({
        search: 'القديم',
        governorateId: governorateOneId,
        page: 1,
        limit: 10,
      });

    expect(response.status).toBe(200);
    // Crucial: distinct verification - no duplicate village rows even though multiple names matched
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(village.id);
    expect(response.body.pagination.totalItems).toBe(1);

    // Search with a different governorate should return 0 results
    const otherGovResponse = await request(app)
      .get('/api/v1/villages')
      .query({
        search: 'القديم',
        governorateId: governorateTwoId,
      });

    expect(otherGovResponse.status).toBe(200);
    expect(otherGovResponse.body.data).toHaveLength(0);
    expect(otherGovResponse.body.pagination.totalItems).toBe(0);
  });

  it.each([
    ['percent', '%', 'بيت%العين'],
    ['underscore', '_', 'بيت_العين'],
  ])('searches for a literal %s rather than a wildcard', async (_label, search, name) => {
    await createVillage({ currentNameAr: name });
    await createVillage({ currentNameAr: 'بيت العسل' });

    const response = await request(app)
      .get('/api/v1/villages')
      .query({ search });

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].currentNameAr).toBe(name);
  });

  it('handles duplicate villages', async () => {
    await createVillage();

    const response = await request(app).post('/api/v1/villages').set('Authorization', editor.auth).send({
      currentNameAr: 'بيرزيت',
      currentNameEn: 'Different English Name',
      governorateId: governorateOneId,
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('VILLAGE_ALREADY_EXISTS');
  });

  it('rejects invalid UUIDs', async () => {
    const response = await request(app).get('/api/v1/villages/not-a-uuid');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});
