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
  HeritageItem,
  Landmark,
} = require('../../src/models');

// Clearly identified fixtures; this suite runs only against DB_TEST_NAME.
const FIXTURE_GOVERNORATE_ID = '66666666-6666-4666-8666-666666666666';
const MISSING_VILLAGE_ID = '99999999-9999-4999-8999-999999999999';

const createFixtureVillage = async (currentNameAr) => {
  const response = await request(app)
    .post('/api/v1/villages')
    .set('Authorization', editor.auth)
    .send({ currentNameAr, governorateId: FIXTURE_GOVERNORATE_ID });
  expect(response.status).toBe(201);
  return response.body.data.id;
};

const postHeritage = (villageId, body = {}) =>
  request(app)
    .post('/api/v1/heritage')
    .set('Authorization', editor.auth)
    .send({ villageId, category: 'CRAFT', name: 'Fixture embroidery', ...body });

const postLandmark = (villageId, body = {}) =>
  request(app)
    .post('/api/v1/landmarks')
    .set('Authorization', editor.auth)
    .send({ villageId, type: 'SPRING', name: 'Fixture spring', ...body });

describe('Heritage and landmarks integration', () => {
  let villageA;
  let villageB;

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
      `TRUNCATE TABLE "heritage_items", "landmarks",
       "village_names", "villages", "governorates" CASCADE`,
    );
    await Governorate.create({
      id: FIXTURE_GOVERNORATE_ID,
      nameAr: 'محافظة اختبار التراث',
      nameEn: 'Fixture Heritage Governorate',
    });
    villageA = await createFixtureVillage('قرية تراث أ');
    villageB = await createFixtureVillage('قرية تراث ب');
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  describe('heritage items', () => {
    it('writes a heritage item with sources and reads it back', async () => {
      const created = await postHeritage(villageA, {
        description: 'Fixture cross-stitch patterns',
        sources: [{ title: 'Fixture oral history', note: 'Interview recording' }],
      });

      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({
        villageId: villageA,
        category: 'CRAFT',
        name: 'Fixture embroidery',
      });

      const listed = await request(app).get(`/api/v1/heritage/${villageA}`);
      expect(listed.status).toBe(200);
      expect(listed.body.data).toEqual([
        expect.objectContaining({
          id: created.body.data.id,
          description: 'Fixture cross-stitch patterns',
          sources: [{ title: 'Fixture oral history', note: 'Interview recording' }],
        }),
      ]);
    });

    it('orders by category then name and filters by category', async () => {
      await postHeritage(villageA, { category: 'FOOD', name: 'Fixture dish B' });
      await postHeritage(villageA, { category: 'FOOD', name: 'Fixture dish A' });
      await postHeritage(villageA, { category: 'CRAFT', name: 'Fixture weaving' });

      const all = await request(app).get(`/api/v1/heritage/${villageA}`);
      const foods = await request(app).get(`/api/v1/heritage/${villageA}?category=FOOD&limit=1`);

      expect(all.body.data.map((item) => `${item.category}:${item.name}`)).toEqual([
        'CRAFT:Fixture weaving',
        'FOOD:Fixture dish A',
        'FOOD:Fixture dish B',
      ]);
      expect(foods.body.data.map((item) => item.name)).toEqual(['Fixture dish A']);
      expect(foods.body.pagination).toEqual({ page: 1, limit: 1, totalItems: 2, totalPages: 2 });
    });

    it('rejects a case-insensitive duplicate but allows the same name in another category', async () => {
      expect((await postHeritage(villageA)).status).toBe(201);
      const duplicate = await postHeritage(villageA, { name: 'FIXTURE EMBROIDERY' });
      const otherCategory = await postHeritage(villageA, { category: 'DRESS' });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error.code).toBe('HERITAGE_ITEM_ALREADY_EXISTS');
      expect(otherCategory.status).toBe(201);
      expect(await HeritageItem.count()).toBe(2);
    });

    it('rejects a physical place type as a heritage category', async () => {
      const response = await postHeritage(villageA, { category: 'SPRING' });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await HeritageItem.count()).toBe(0);
    });
  });

  describe('landmarks', () => {
    it('stores coordinates and returns them as numbers', async () => {
      const created = await postLandmark(villageA, {
        type: 'ARCHAEOLOGICAL_SITE',
        name: 'Fixture tell',
        historicalPeriod: 'Bronze Age',
        coordinates: { latitude: 31.912345, longitude: 35.212345 },
        sources: [{ title: 'Fixture excavation report', year: 1972 }],
      });

      expect(created.status).toBe(201);
      const listed = await request(app).get(`/api/v1/landmarks/${villageA}?type=ARCHAEOLOGICAL_SITE`);
      expect(listed.body.data).toEqual([
        expect.objectContaining({
          name: 'Fixture tell',
          historicalPeriod: 'Bronze Age',
          coordinates: { latitude: 31.912345, longitude: 35.212345 },
          sources: [{ title: 'Fixture excavation report', year: 1972 }],
        }),
      ]);
    });

    it('accepts a landmark without a known location', async () => {
      const created = await postLandmark(villageA, { type: 'VIEWPOINT', name: 'Fixture viewpoint' });

      expect(created.status).toBe(201);
      expect(created.body.data.coordinates).toBeNull();
    });

    it('rejects a duplicate landmark and invalid coordinates without writing', async () => {
      expect((await postLandmark(villageA)).status).toBe(201);
      const duplicate = await postLandmark(villageA, { name: 'fixture SPRING' });
      const invalid = await postLandmark(villageA, {
        name: 'Fixture other spring',
        coordinates: { latitude: 120, longitude: 35 },
      });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error.code).toBe('LANDMARK_ALREADY_EXISTS');
      expect(invalid.status).toBe(400);
      expect(await Landmark.count()).toBe(1);
    });

    it('orders by type then name', async () => {
      await postLandmark(villageA, { type: 'VIEWPOINT', name: 'Fixture hilltop' });
      await postLandmark(villageA, { type: 'SPRING', name: 'Fixture spring B' });
      await postLandmark(villageA, { type: 'SPRING', name: 'Fixture spring A' });

      const listed = await request(app).get(`/api/v1/landmarks/${villageA}`);

      expect(listed.body.data.map((item) => `${item.type}:${item.name}`)).toEqual([
        'SPRING:Fixture spring A',
        'SPRING:Fixture spring B',
        'VIEWPOINT:Fixture hilltop',
      ]);
    });
  });

  describe('village ownership', () => {
    it('returns empty lists for a village without records', async () => {
      const heritage = await request(app).get(`/api/v1/heritage/${villageB}`);
      const landmarks = await request(app).get(`/api/v1/landmarks/${villageB}`);

      expect(heritage.body).toMatchObject({ success: true, data: [], pagination: { totalItems: 0 } });
      expect(landmarks.body).toMatchObject({ success: true, data: [], pagination: { totalItems: 0 } });
    });

    it('does not leak records between villages', async () => {
      await postHeritage(villageA);
      await postLandmark(villageA);

      const heritage = await request(app).get(`/api/v1/heritage/${villageB}`);
      const landmarks = await request(app).get(`/api/v1/landmarks/${villageB}`);

      expect(heritage.body.data).toEqual([]);
      expect(landmarks.body.data).toEqual([]);
    });

    it.each(['heritage', 'landmarks'])(
      'returns VILLAGE_NOT_FOUND for /%s reads and writes on a missing village',
      async (resource) => {
        const read = await request(app).get(`/api/v1/${resource}/${MISSING_VILLAGE_ID}`);
        const write =
          resource === 'heritage'
            ? await postHeritage(MISSING_VILLAGE_ID)
            : await postLandmark(MISSING_VILLAGE_ID);

        expect(read.status).toBe(404);
        expect(read.body.error.code).toBe('VILLAGE_NOT_FOUND');
        expect(write.status).toBe(404);
      },
    );

    it('rejects unauthenticated writes without changing data', async () => {
      const heritage = await request(app)
        .post('/api/v1/heritage')
        .send({ villageId: villageA, category: 'FOOD', name: 'Fixture dish' });
      const landmark = await request(app)
        .post('/api/v1/landmarks')
        .send({ villageId: villageA, type: 'SPRING', name: 'Fixture spring' });

      expect(heritage.status).toBe(401);
      expect(landmark.status).toBe(401);
      expect(await HeritageItem.count()).toBe(0);
      expect(await Landmark.count()).toBe(0);
    });

    it('removes heritage and landmarks when their village is deleted', async () => {
      await postHeritage(villageA);
      await postLandmark(villageA);

      const deleted = await request(app).delete(`/api/v1/villages/${villageA}`).set('Authorization', admin.auth);

      expect(deleted.status).toBe(204);
      expect(await HeritageItem.count()).toBe(0);
      expect(await Landmark.count()).toBe(0);
    });
  });
});
