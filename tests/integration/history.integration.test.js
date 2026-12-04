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
  HistoricalEvent,
  HistoricalOverview,
} = require('../../src/models');

// Clearly identified fixtures; this suite runs only against DB_TEST_NAME.
const FIXTURE_GOVERNORATE_ID = '55555555-5555-4555-8555-555555555555';
const MISSING_VILLAGE_ID = '99999999-9999-4999-8999-999999999999';

const createFixtureVillage = async (currentNameAr) => {
  const response = await request(app)
    .post('/api/v1/villages')
    .set('Authorization', editor.auth)
    .send({ currentNameAr, governorateId: FIXTURE_GOVERNORATE_ID });
  expect(response.status).toBe(201);
  return response.body.data.id;
};

const postOverview = (villageId, body = {}) =>
  request(app)
    .post('/api/v1/history')
    .set('Authorization', editor.auth)
    .send({ entryType: 'OVERVIEW', villageId, summary: 'Fixture overview', ...body });

const postEvent = (villageId, body = {}) =>
  request(app)
    .post('/api/v1/history')
    .set('Authorization', editor.auth)
    .send({
      entryType: 'EVENT',
      villageId,
      title: 'Fixture event',
      startDate: { year: 1948 },
      ...body,
    });

describe('Village history integration', () => {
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
      `TRUNCATE TABLE "historical_overviews", "historical_events",
       "village_names", "villages", "governorates" CASCADE`,
    );
    await Governorate.create({
      id: FIXTURE_GOVERNORATE_ID,
      nameAr: 'محافظة اختبار',
      nameEn: 'Fixture Governorate',
    });
    villageA = await createFixtureVillage('قرية اختبار أ');
    villageB = await createFixtureVillage('قرية اختبار ب');
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  describe('historical overview', () => {
    it('writes an overview with sources and reads it back', async () => {
      const created = await postOverview(villageA, {
        summary: 'Fixture overview text',
        sources: [{ title: 'Fixture archive', year: 1945, pages: '12-14' }],
      });

      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({ entryType: 'OVERVIEW', revision: 1 });

      const fetched = await request(app).get(`/api/v1/history/${villageA}`);
      expect(fetched.status).toBe(200);
      expect(fetched.body.data.overview).toMatchObject({
        id: created.body.data.id,
        villageId: villageA,
        revision: 1,
        summary: 'Fixture overview text',
        sources: [{ title: 'Fixture archive', year: 1945, pages: '12-14' }],
      });
    });

    it('keeps earlier revisions and rejects a stale base revision', async () => {
      const first = await postOverview(villageA, { summary: 'Account one' });
      const second = await postOverview(villageA, { summary: 'Account two', baseRevision: 1 });
      const stale = await postOverview(villageA, { summary: 'Stale edit', baseRevision: 1 });

      expect(first.status).toBe(201);
      expect(second.status).toBe(201);
      expect(second.body.data.revision).toBe(2);
      expect(stale.status).toBe(409);
      expect(stale.body.error).toMatchObject({
        code: 'OVERVIEW_REVISION_CONFLICT',
        details: { currentRevision: 2, baseRevision: 1 },
      });

      const revisions = await HistoricalOverview.findAll({
        where: { villageId: villageA },
        order: [['revision', 'ASC']],
      });
      expect(revisions.map((revision) => revision.summary)).toEqual([
        'Account one',
        'Account two',
      ]);
      const fetched = await request(app).get(`/api/v1/history/${villageA}`);
      expect(fetched.body.data.overview.summary).toBe('Account two');
    });

    it('lets only one of two concurrent first revisions win', async () => {
      const results = await Promise.all([
        postOverview(villageA, { summary: 'Writer one' }),
        postOverview(villageA, { summary: 'Writer two' }),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
      expect(await HistoricalOverview.count({ where: { villageId: villageA } })).toBe(1);
    });
  });

  describe('timeline events', () => {
    it('returns events chronologically, unknown precision first within a year', async () => {
      const writes = [
        { title: 'E 1948', startDate: { year: 1948 } },
        { title: 'E 1917-11-02', startDate: { year: 1917, month: 11, day: 2 } },
        { title: 'E 1917', startDate: { year: 1917 }, isApproximate: true },
        { title: 'E BCE', startDate: { year: -1200 }, certainty: 'DISPUTED' },
      ];
      for (const body of writes) {
        expect((await postEvent(villageA, body)).status).toBe(201);
      }

      const pageOne = await request(app).get(`/api/v1/history/${villageA}?limit=3`);
      const pageTwo = await request(app).get(`/api/v1/history/${villageA}?limit=3&page=2`);

      expect(pageOne.status).toBe(200);
      expect(pageOne.body.data.events.map((event) => event.title)).toEqual([
        'E BCE',
        'E 1917',
        'E 1917-11-02',
      ]);
      expect(pageTwo.body.data.events.map((event) => event.title)).toEqual(['E 1948']);
      expect(pageOne.body.data.events[0]).toMatchObject({
        startDate: { year: -1200, month: null, day: null },
        certainty: 'DISPUTED',
      });
      expect(pageOne.body.data.events[1].isApproximate).toBe(true);
      expect(pageOne.body.pagination).toEqual({ page: 1, limit: 3, totalItems: 4, totalPages: 2 });
    });

    it('stores event sources and end dates', async () => {
      const created = await postEvent(villageA, {
        startDate: { year: 1936, month: 4 },
        endDate: { year: 1939 },
        sources: [{ title: 'Fixture newspaper', publisher: 'Fixture press', year: 1936 }],
      });

      expect(created.status).toBe(201);
      const fetched = await request(app).get(`/api/v1/history/${villageA}`);
      expect(fetched.body.data.events[0]).toMatchObject({
        startDate: { year: 1936, month: 4, day: null },
        endDate: { year: 1939, month: null, day: null },
        sources: [{ title: 'Fixture newspaper', publisher: 'Fixture press', year: 1936 }],
      });
    });

    it('keeps conflicting accounts but rejects an exact case-insensitive duplicate', async () => {
      expect((await postEvent(villageA, { startDate: { year: 1948 } })).status).toBe(201);
      expect(
        (await postEvent(villageA, { startDate: { year: 1949 }, certainty: 'DISPUTED' })).status,
      ).toBe(201);

      const duplicate = await postEvent(villageA, {
        title: 'FIXTURE EVENT',
        startDate: { year: 1948 },
      });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error.code).toBe('HISTORICAL_EVENT_ALREADY_EXISTS');
      expect(await HistoricalEvent.count()).toBe(2);
    });

    it('rejects invalid dates without writing', async () => {
      const response = await postEvent(villageA, { startDate: { year: 2023, month: 2, day: 29 } });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await HistoricalEvent.count()).toBe(0);
    });
  });

  describe('empty, missing, isolated, and unauthenticated cases', () => {
    it('returns an empty history for a village without records', async () => {
      const response = await request(app).get(`/api/v1/history/${villageB}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual({ villageId: villageB, overview: null, events: [] });
      expect(response.body.pagination.totalItems).toBe(0);
    });

    it('returns VILLAGE_NOT_FOUND for reads and writes to a missing village', async () => {
      const read = await request(app).get(`/api/v1/history/${MISSING_VILLAGE_ID}`);
      const write = await postEvent(MISSING_VILLAGE_ID);

      expect(read.status).toBe(404);
      expect(read.body.error.code).toBe('VILLAGE_NOT_FOUND');
      expect(write.status).toBe(404);
      expect(await HistoricalEvent.count()).toBe(0);
    });

    it('does not leak history between villages', async () => {
      await postOverview(villageA, { summary: 'Only for A' });
      await postEvent(villageA);

      const response = await request(app).get(`/api/v1/history/${villageB}`);

      expect(response.body.data).toEqual({ villageId: villageB, overview: null, events: [] });
    });

    it('rejects unauthenticated writes without changing data', async () => {
      const response = await request(app)
        .post('/api/v1/history')
        .send({ entryType: 'EVENT', villageId: villageA, title: 'x', startDate: { year: 1948 } });

      expect(response.status).toBe(401);
      expect(await HistoricalEvent.count()).toBe(0);
    });

    it('removes history when its village is deleted', async () => {
      await postOverview(villageA);
      await postEvent(villageA);

      const deleted = await request(app).delete(`/api/v1/villages/${villageA}`).set('Authorization', admin.auth);

      expect(deleted.status).toBe(204);
      expect(await HistoricalOverview.count()).toBe(0);
      expect(await HistoricalEvent.count()).toBe(0);
    });
  });
});
