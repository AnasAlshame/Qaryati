const request = require('supertest');
const { editorAuth, adminAuth } = require('./helpers/auth-session');
const {
  assertPerson5TestEnvironment,
  verifyPerson5TestDatabase,
} = require('./helpers/person5-database-safety');
const { app } = require('../../src/app');

const {
  sequelize,
  connectDatabase,
  disconnectDatabase,
} = require('../../src/config/database');

const {
  initializeModels,
  Governorate,
  Role,
  User,
  EconomicActivity,
} = require('../../src/models');

const {
  hashPassword,
} = require('../../src/utils/password-hasher');

const governorateId =
  '22222222-2222-4222-8222-222222222222';

const missingVillageId =
  '99999999-9999-4999-8999-999999999999';

const roleIds = {
  ADMIN: '40000000-0000-4000-8000-000000000001',
  EDITOR: '40000000-0000-4000-8000-000000000002',
  VIEWER: '40000000-0000-4000-8000-000000000003',
};

const password = 'StrongEconomyTestPassword2026!';

const createVillage = async (nameAr, nameEn) => {
  const response = await request(app)
    .post('/api/v1/villages')
    .set('Authorization', await editorAuth())
    .send({
      currentNameAr: nameAr,
      currentNameEn: nameEn,
      governorateId,
    });

  expect(response.status).toBe(201);
  return response.body.data.id;
};

const createActivity = (villageId, overrides = {}) =>
  EconomicActivity.create({
    villageId,
    nameAr: 'صناعة الصابون',
    nameEn: 'Soap Production',
    sector: 'INDUSTRY',
    description: null,
    ...overrides,
  });

const createSession = async (roleCode) => {
  const email =
    `${roleCode.toLowerCase()}-economy@example.com`;

  const user = await User.create({
    email,
    passwordHash: await hashPassword(password),
    roleId: roleIds[roleCode],
  });

  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });

  expect(login.status).toBe(200);

  return {
    user,
    token: login.body.data.accessToken,
  };
};

describe('Economy PostgreSQL Integration', () => {
  let villageId;
  let baseUrl;

  beforeAll(async () => {
    assertPerson5TestEnvironment();

    initializeModels(sequelize);
    await connectDatabase();
    await verifyPerson5TestDatabase(sequelize);
  });

  beforeEach(async () => {
    await verifyPerson5TestDatabase(sequelize);

    await sequelize.query(
      'TRUNCATE TABLE ' +
      '"economic_activities", ' +
      '"agricultural_products", ' +
      '"village_names", ' +
      '"villages", ' +
      '"governorates", ' +
      '"users", ' +
      '"roles" CASCADE',
    );

    await Role.bulkCreate([
      {
        id: roleIds.ADMIN,
        code: 'ADMIN',
        description: 'System administrator',
      },
      {
        id: roleIds.EDITOR,
        code: 'EDITOR',
        description: 'Content editor',
      },
      {
        id: roleIds.VIEWER,
        code: 'VIEWER',
        description: 'Read-only user',
      },
    ]);

    await Governorate.create({
      id: governorateId,
      nameAr: 'محافظة رام الله والبيرة',
      nameEn: 'Ramallah and Al-Bireh',
    });

    villageId = await createVillage('بيرزيت', 'Birzeit');
    baseUrl = `/api/v1/economy/${villageId}`;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('lists activities with sector filtering and pagination', async () => {
    await createActivity(villageId, {
      nameAr: 'تجارة الملابس',
      nameEn: 'Clothing Trade',
      sector: 'TRADE',
    });

    await createActivity(villageId, {
      nameAr: 'تجارة المواد الغذائية',
      nameEn: 'Food Trade',
      sector: 'TRADE',
    });

    await createActivity(villageId);

    const response = await request(app)
      .get(baseUrl)
      .query({
        sector: 'TRADE',
        page: 2,
        limit: 1,
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].sector).toBe('TRADE');

    expect(response.body.pagination).toEqual({
      page: 2,
      limit: 1,
      totalItems: 2,
      totalPages: 2,
    });
  });

  it('retrieves an existing activity', async () => {
    const activity = await createActivity(villageId);

    const response = await request(app)
      .get(`${baseUrl}/${activity.id}`);

    expect(response.status).toBe(200);

    expect(response.body.data).toMatchObject({
      id: activity.id,
      villageId,
      nameAr: 'صناعة الصابون',
      sector: 'INDUSTRY',
    });
  });

  it('returns 404 for an unknown activity', async () => {
    const activityId =
      '33333333-3333-4333-8333-333333333333';

    const response = await request(app)
      .get(`${baseUrl}/${activityId}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe('ECONOMIC_ACTIVITY_NOT_FOUND');
  });

  it.each(['EDITOR', 'ADMIN'])(
    'allows %s to create, update and delete activities',
    async (roleCode) => {
      const { token } = await createSession(roleCode);
      const authorization = `Bearer ${token}`;

      const created = await request(app)
        .post(baseUrl)
        .set('Authorization', authorization)
        .send({
          nameAr: 'صناعة الصابون',
          nameEn: 'Soap Production',
          sector: 'INDUSTRY',
        });

      expect(created.status).toBe(201);

      expect(created.body.data).toMatchObject({
        villageId,
        nameAr: 'صناعة الصابون',
        sector: 'INDUSTRY',
      });

      const activityId = created.body.data.id;

      const updated = await request(app)
        .patch(`${baseUrl}/${activityId}`)
        .set('Authorization', authorization)
        .send({
          sector: 'CRAFTS',
          description: 'Traditional Palestinian craft',
        });

      expect(updated.status).toBe(200);

      expect(updated.body.data).toMatchObject({
        sector: 'CRAFTS',
        description: 'Traditional Palestinian craft',
      });

      const stored = await EconomicActivity.findByPk(
        activityId,
      );

      expect(stored).not.toBeNull();
      expect(stored.sector).toBe('CRAFTS');

      const deleted = await request(app)
        .delete(`${baseUrl}/${activityId}`)
        .set('Authorization', authorization);

      expect(deleted.status).toBe(204);

      expect(
        await EconomicActivity.count({
          where: { id: activityId },
        }),
      ).toBe(0);
    },
  );

  it('rejects unauthenticated write operations', async () => {
    const activity = await createActivity(villageId);

    const responses = await Promise.all([
      request(app)
        .post(baseUrl)
        .send({
          nameAr: 'تجارة',
          sector: 'TRADE',
        }),
      request(app)
        .patch(`${baseUrl}/${activity.id}`)
        .send({ sector: 'CRAFTS' }),
      request(app)
        .delete(`${baseUrl}/${activity.id}`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    }

    expect(await EconomicActivity.count()).toBe(1);
  });

  it('rejects VIEWER write operations', async () => {
    const { token } = await createSession('VIEWER');
    const activity = await createActivity(villageId);

    const authorization = `Bearer ${token}`;

    const responses = await Promise.all([
      request(app)
        .post(baseUrl)
        .set('Authorization', authorization)
        .send({
          nameAr: 'تجارة',
          sector: 'TRADE',
        }),
      request(app)
        .patch(`${baseUrl}/${activity.id}`)
        .set('Authorization', authorization)
        .send({ sector: 'CRAFTS' }),
      request(app)
        .delete(`${baseUrl}/${activity.id}`)
        .set('Authorization', authorization),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    const stored = await EconomicActivity.findByPk(
      activity.id,
    );

    expect(stored).not.toBeNull();
    expect(stored.sector).toBe('INDUSTRY');
    expect(await EconomicActivity.count()).toBe(1);
  });

  it('applies role downgrades to existing JWTs', async () => {
    const { user, token } = await createSession('EDITOR');

    await User.update(
      { roleId: roleIds.VIEWER },
      { where: { id: user.id } },
    );

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({
        nameAr: 'تجارة',
        sector: 'TRADE',
      });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(await EconomicActivity.count()).toBe(0);
  });

  it('rejects disabled users with existing JWTs', async () => {
    const { user, token } = await createSession('ADMIN');

    await User.update(
      { isActive: false },
      { where: { id: user.id } },
    );

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({
        nameAr: 'تجارة',
        sector: 'TRADE',
      });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(await EconomicActivity.count()).toBe(0);
  });

  it('prevents cross-village access and modification', async () => {
    const otherVillageId = await createVillage(
      'سبسطية',
      'Sebastia',
    );

    const activity = await createActivity(otherVillageId);
    const { token } = await createSession('ADMIN');

    const authorization = `Bearer ${token}`;

    const list = await request(app).get(baseUrl);

    const detail = await request(app)
      .get(`${baseUrl}/${activity.id}`);

    const update = await request(app)
      .patch(`${baseUrl}/${activity.id}`)
      .set('Authorization', authorization)
      .send({ sector: 'TRADE' });

    const deletion = await request(app)
      .delete(`${baseUrl}/${activity.id}`)
      .set('Authorization', authorization);

    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(0);

    expect(detail.status).toBe(404);
    expect(update.status).toBe(404);
    expect(deletion.status).toBe(404);

    const stored = await EconomicActivity.findByPk(
      activity.id,
    );

    expect(stored).not.toBeNull();
    expect(stored.villageId).toBe(otherVillageId);
    expect(stored.sector).toBe('INDUSTRY');
  });

  it('rejects invalid inputs for authorized users', async () => {
    const { token } = await createSession('EDITOR');

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({
        nameAr: 'English Only',
        sector: 'INVALID',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(await EconomicActivity.count()).toBe(0);
  });

  it('returns VILLAGE_NOT_FOUND for unknown villages', async () => {
    const response = await request(app).get(
      `/api/v1/economy/${missingVillageId}`,
    );

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('VILLAGE_NOT_FOUND');
  });

  it('cascades activity deletion when the village is deleted', async () => {
    const activity = await createActivity(villageId);

    const deleted = await request(app)
      .delete(`/api/v1/villages/${villageId}`)
      .set('Authorization', await adminAuth());

    expect(deleted.status).toBe(204);

    expect(
      await EconomicActivity.count({
        where: { id: activity.id },
      }),
    ).toBe(0);
  });

  it('rejects whitespace-only English activity names in direct PostgreSQL updates', async () => {
    const activity = await createActivity(villageId);

    await expect(
      sequelize.query(
        'UPDATE "economic_activities" SET "name_en" = :name ' +
          'WHERE "id" = :activityId',
        {
          replacements: { name: '   ', activityId: activity.id },
        },
      ),
    ).rejects.toMatchObject({
      parent: {
        code: '23514',
        constraint: 'economic_activities_name_en_not_blank',
      },
    });

    await activity.reload();
    expect(activity.nameEn).toBe('Soap Production');
  });

  it('allows a NULL optional English name at the database layer', async () => {
    const activity = await createActivity(villageId);

    await sequelize.query(
      'UPDATE "economic_activities" SET "name_en" = NULL ' +
        'WHERE "id" = :activityId',
      { replacements: { activityId: activity.id } },
    );

    await activity.reload();
    expect(activity.nameEn).toBeNull();
  });
});
