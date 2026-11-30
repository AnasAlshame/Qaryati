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

const governorateId = '22222222-2222-4222-8222-222222222222';

const createVillage = async (overrides = {}) => {
  const response = await request(app)
    .post('/api/v1/villages')
    .set('Authorization', editor.auth)
    .send({
      currentNameAr: 'سبسطية',
      currentNameEn: 'Sebastia',
      governorateId,
      ...overrides,
    });
  expect(response.status).toBe(201);
  return response.body.data;
};

describe('Village Names Integration & Edge Cases', () => {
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
    await Governorate.create({
      id: governorateId,
      nameAr: 'محافظة نابلس',
      nameEn: 'Nablus',
    });
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('manages full lifecycle of manageable village names (POST, GET, PATCH, DELETE)', async () => {
    const village = await createVillage();

    // 1. Add historical name
    const createRes = await request(app)
      .post(`/api/v1/villages/${village.id}/names`)
      .set('Authorization', editor.auth)
      .send({
        name: 'السامرة',
        language: 'ar',
        type: 'HISTORICAL',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.name).toBe('السامرة');
    const nameId = createRes.body.data.id;

    // 2. List manageable names (excludes CURRENT names)
    const listRes = await request(app).get(`/api/v1/villages/${village.id}/names`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].id).toBe(nameId);

    // 3. Update manageable name (PATCH)
    const updateRes = await request(app)
      .patch(`/api/v1/villages/${village.id}/names/${nameId}`)
      .set('Authorization', editor.auth)
      .send({
        name: 'شومرون',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('شومرون');

    // 4. Delete manageable name
    const deleteRes = await request(app).delete(`/api/v1/villages/${village.id}/names/${nameId}`).set('Authorization', editor.auth);
    expect(deleteRes.status).toBe(204);

    // 5. Verify deletion
    const listAfterDelete = await request(app).get(`/api/v1/villages/${village.id}/names`);
    expect(listAfterDelete.status).toBe(200);
    expect(listAfterDelete.body.data).toHaveLength(0);
  });

  it('prevents duplicate manageable names for same language and type (case-insensitive)', async () => {
    const village = await createVillage();

    const first = await request(app)
      .post(`/api/v1/villages/${village.id}/names`)
      .set('Authorization', editor.auth)
      .send({
        name: 'Samaria',
        language: 'en',
        type: 'HISTORICAL',
      });
    expect(first.status).toBe(201);

    const duplicate = await request(app)
      .post(`/api/v1/villages/${village.id}/names`)
      .set('Authorization', editor.auth)
      .send({
        name: 'samaria', // lower case check
        language: 'en',
        type: 'HISTORICAL',
      });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('VILLAGE_NAME_ALREADY_EXISTS');
  });

  it('allows same village name in different governorates', async () => {
    const secondGovId = '33333333-3333-4333-8333-333333333333';
    await Governorate.create({
      id: secondGovId,
      nameAr: 'محافظة جنين',
      nameEn: 'Jenin',
    });

    const v1 = await request(app)
      .post('/api/v1/villages')
      .set('Authorization', editor.auth)
      .send({
        currentNameAr: 'طيبة',
        governorateId,
      });
    expect(v1.status).toBe(201);

    const v2 = await request(app)
      .post('/api/v1/villages')
      .set('Authorization', editor.auth)
      .send({
        currentNameAr: 'طيبة',
        governorateId: secondGovId,
      });
    expect(v2.status).toBe(201);
  });
});
