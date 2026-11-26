const request = require('supertest');
const { app } = require('../../src/app');
const {
  sequelize,
  connectDatabase,
  disconnectDatabase,
} = require('../../src/config/database');
const {
  initializeModels,
  AuditLog,
  Governorate,
  HeritageItem,
  HistoricalEvent,
  HistoricalOverview,
  Landmark,
} = require('../../src/models');
const { auditLogRepository } = require('../../src/repositories/audit-log.repository');
const { auditService, REDACTED } = require('../../src/services/audit.service');
const { FIXTURE_ACTOR, withActor } = require('../helpers/authenticated-app');

// Clearly identified fixtures; this suite runs only against DB_TEST_NAME.
const FIXTURE_GOVERNORATE_ID = '77777777-7777-4777-8777-777777777777';
const authedApp = withActor(app);

const writes = {
  HistoricalEvent: (villageId) => ({
    path: '/api/v1/history',
    body: { entryType: 'EVENT', villageId, title: 'Fixture event', startDate: { year: 1948 } },
    model: HistoricalEvent,
  }),
  HistoricalOverview: (villageId) => ({
    path: '/api/v1/history',
    body: { entryType: 'OVERVIEW', villageId, summary: 'Fixture overview' },
    model: HistoricalOverview,
  }),
  HeritageItem: (villageId) => ({
    path: '/api/v1/heritage',
    body: { villageId, category: 'FOOD', name: 'Fixture dish' },
    model: HeritageItem,
  }),
  Landmark: (villageId) => ({
    path: '/api/v1/landmarks',
    body: { villageId, type: 'SPRING', name: 'Fixture spring' },
    model: Landmark,
  }),
};

describe('Audit trail integration', () => {
  let villageId;

  beforeAll(async () => {
    initializeModels(sequelize);
    await connectDatabase();
  });

  beforeEach(async () => {
    await sequelize.query(
      `TRUNCATE TABLE "audit_logs", "historical_overviews", "historical_events",
       "heritage_items", "landmarks", "village_names", "villages", "governorates" CASCADE`,
    );
    await Governorate.create({
      id: FIXTURE_GOVERNORATE_ID,
      nameAr: 'محافظة اختبار التدقيق',
      nameEn: 'Fixture Audit Governorate',
    });
    const village = await request(app)
      .post('/api/v1/villages')
      .send({ currentNameAr: 'قرية تدقيق', governorateId: FIXTURE_GOVERNORATE_ID });
    villageId = village.body.data.id;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it.each(Object.keys(writes))(
    'records who created a %s, when, and the created state',
    async (entityType) => {
      const { path, body } = writes[entityType](villageId);
      const before = new Date();

      const response = await request(authedApp).post(path).send(body);

      expect(response.status).toBe(201);
      const audits = await AuditLog.findAll({ raw: true });
      expect(audits).toHaveLength(1);
      expect(audits[0]).toMatchObject({
        actorId: FIXTURE_ACTOR.id,
        actorRole: FIXTURE_ACTOR.role,
        action: 'CREATE',
        entityType,
        entityId: response.body.data.id,
        villageId,
      });
      expect(audits[0].createdAt.getTime()).toBeGreaterThanOrEqual(before.getTime() - 1000);
      expect(audits[0].changes.before).toBeNull();
      expect(audits[0].changes.after.id).toBe(response.body.data.id);
    },
  );

  it.each(Object.keys(writes))(
    'rolls back the %s when its audit record cannot be stored',
    async (entityType) => {
      const { path, body, model } = writes[entityType](villageId);
      jest
        .spyOn(auditLogRepository, 'create')
        .mockRejectedValueOnce(new Error('simulated audit store failure'));
      jest.spyOn(console, 'error').mockImplementation(() => {});

      const response = await request(authedApp).post(path).send(body);

      expect(response.status).toBe(500);
      expect(response.body.error.code).toBe('INTERNAL_SERVER_ERROR');
      expect(await model.count()).toBe(0);
      expect(await AuditLog.count()).toBe(0);
    },
  );

  it('attributes each change to the authenticated user, not to the request body', async () => {
    const adminApp = withActor(app, { ...FIXTURE_ACTOR, id: 'fixture-admin-0002', role: 'ADMIN' });

    const spoofed = await request(adminApp)
      .post('/api/v1/landmarks')
      .send({ villageId, type: 'SPRING', name: 'Fixture spring', actorId: 'someone-else' });
    const accepted = await request(adminApp)
      .post('/api/v1/landmarks')
      .send({ villageId, type: 'SPRING', name: 'Fixture spring' });

    expect(spoofed.status).toBe(400);
    expect(accepted.status).toBe(201);
    const audits = await AuditLog.findAll({ raw: true });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ actorId: 'fixture-admin-0002', actorRole: 'ADMIN' });
  });

  it('writes nothing for unauthenticated, inactive, or VIEWER requests', async () => {
    const { path, body } = writes.Landmark(villageId);

    const anonymous = await request(app).post(path).send(body);
    const inactive = await request(withActor(app, { ...FIXTURE_ACTOR, isActive: false }))
      .post(path)
      .send(body);
    const viewer = await request(withActor(app, { ...FIXTURE_ACTOR, role: 'VIEWER' }))
      .post(path)
      .send(body);

    expect([anonymous.status, inactive.status, viewer.status]).toEqual([401, 401, 403]);
    expect(await Landmark.count()).toBe(0);
    expect(await AuditLog.count()).toBe(0);
  });

  it('records the superseded revision and does not audit a rejected conflicting edit', async () => {
    const send = (body) =>
      request(authedApp)
        .post('/api/v1/history')
        .send({ entryType: 'OVERVIEW', villageId, ...body });

    expect((await send({ summary: 'Account one' })).status).toBe(201);
    expect((await send({ summary: 'Account two', baseRevision: 1 })).status).toBe(201);
    const stale = await send({ summary: 'Stale edit', baseRevision: 1 });

    expect(stale.status).toBe(409);
    const audits = await AuditLog.findAll({ raw: true });
    audits.sort((a, b) => a.changes.after.revision - b.changes.after.revision);
    expect(audits).toHaveLength(2);
    expect(audits.map((audit) => audit.changes.after.supersedesRevision)).toEqual([null, 1]);
    expect(audits.map((audit) => audit.changes.after.summary)).toEqual([
      'Account one',
      'Account two',
    ]);
  });

  it('keeps audit records after the village is deleted', async () => {
    await request(authedApp).post('/api/v1/heritage').send(writes.HeritageItem(villageId).body);

    const deleted = await request(app).delete(`/api/v1/villages/${villageId}`);

    expect(deleted.status).toBe(204);
    expect(await HeritageItem.count()).toBe(0);
    expect(await AuditLog.count({ where: { villageId } })).toBe(1);
  });

  it('lets other modules record changes and redacts sensitive fields in PostgreSQL', async () => {
    // Example of how a teammate's service would record its own change.
    await sequelize.transaction((transaction) =>
      auditService.record(
        {
          actor: { id: 'fixture-admin-0003', role: 'ADMIN' },
          action: 'UPDATE',
          entityType: 'User',
          entityId: 'fixture-user-0001',
          before: { email: 'old@example.test', passwordHash: 'old-hash', role: 'VIEWER' },
          after: { email: 'old@example.test', passwordHash: 'new-hash', role: 'EDITOR' },
        },
        transaction,
      ),
    );

    await sequelize.transaction((transaction) =>
      auditService.record(
        {
          actor: { id: 'fixture-admin-0003', role: 'ADMIN' },
          action: 'CREATE',
          entityType: 'ExternalApiCredential',
          entityId: 'fixture-credential-0001',
          after: { provider: 'fixture-geocoder', apiKey: 'fixture-secret-value' },
        },
        transaction,
      ),
    );

    const update = await AuditLog.findOne({ where: { entityType: 'User' }, raw: true });
    const create = await AuditLog.findOne({
      where: { entityType: 'ExternalApiCredential' },
      raw: true,
    });
    // Only the changed field is kept; the hash is redacted on both sides, so it is not a change.
    expect(update).toMatchObject({ action: 'UPDATE', entityType: 'User', villageId: null });
    expect(update.changes).toEqual({ before: { role: 'VIEWER' }, after: { role: 'EDITOR' } });
    expect(create.changes.after).toEqual({ provider: 'fixture-geocoder', apiKey: REDACTED });
    const stored = JSON.stringify([update.changes, create.changes]);
    expect(stored).not.toContain('old-hash');
    expect(stored).not.toContain('new-hash');
    expect(stored).not.toContain('fixture-secret-value');
  });
});
