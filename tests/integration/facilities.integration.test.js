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
  Facility,
} = require('../../src/models');

const {
  hashPassword,
} = require('../../src/utils/password-hasher');

const governorateId =
  '22222222-2222-4222-8222-222222222222';

const missingVillageId =
  '99999999-9999-4999-8999-999999999999';

const missingFacilityId =
  '88888888-8888-4888-8888-888888888888';

const roleIds = {
  ADMIN: '40000000-0000-4000-8000-000000000001',
  EDITOR: '40000000-0000-4000-8000-000000000002',
  VIEWER: '40000000-0000-4000-8000-000000000003',
};

const password = 'StrongFacilityTestPassword2026!';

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

const createFacility = (villageId, overrides = {}) =>
  Facility.create({
    villageId,
    nameAr: 'مدرسة بيرزيت',
    nameEn: 'Birzeit School',
    category: 'EDUCATION',
    description: null,
    addressAr: null,
    contactPhone: null,
    ...overrides,
  });

const createSession = async (roleCode) => {
  const email =
    `${roleCode.toLowerCase()}-facility@example.com`;

  const user = await User.create({
    email,
    passwordHash: await hashPassword(password),
    roleId: roleIds[roleCode],
  });

  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });

  expect(login.status).toBe(200);
  expect(login.body.data.accessToken).toEqual(
    expect.any(String),
  );

  return {
    user,
    token: login.body.data.accessToken,
  };
};

describe('Facilities PostgreSQL Integration', () => {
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
      '"facilities", ' +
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
    baseUrl = '/api/v1/facilities';
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('lists facilities with category filtering and pagination', async () => {
    await createFacility(villageId);

    await createFacility(villageId, {
      nameAr: 'مدرسة أخرى',
      nameEn: 'Another School',
    });

    await createFacility(villageId, {
      nameAr: 'مركز صحي',
      nameEn: 'Health Center',
      category: 'HEALTHCARE',
    });

    const response = await request(app)
      .get(baseUrl)
      .query({
        villageId,
        category: 'EDUCATION',
        page: 2,
        limit: 1,
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].category).toBe('EDUCATION');

    expect(response.body.pagination).toEqual({
      page: 2,
      limit: 1,
      totalItems: 2,
      totalPages: 2,
    });
  });

  it('returns public facility details', async () => {
    const facility = await createFacility(villageId);

    const response = await request(app)
      .get(`${baseUrl}/${facility.id}`);

    expect(response.status).toBe(200);

    expect(response.body.data).toMatchObject({
      id: facility.id,
      villageId,
      nameAr: 'مدرسة بيرزيت',
      category: 'EDUCATION',
    });
  });

  it('returns 404 for an unknown facility', async () => {
    const response = await request(app)
      .get(`${baseUrl}/${missingFacilityId}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe('FACILITY_NOT_FOUND');
  });

  it('rejects invalid filters and IDs', async () => {
    const responses = await Promise.all([
      request(app).get(baseUrl),
      request(app).get(baseUrl).query({
        villageId,
        category: 'INVALID',
      }),
      request(app).get(baseUrl).query({
        villageId,
        limit: 101,
      }),
      request(app).get(`${baseUrl}/invalid`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(response.body.error.code)
        .toBe('VALIDATION_ERROR');
    }
  });

  it('returns 404 for a missing village when listing', async () => {
    const response = await request(app)
      .get(baseUrl)
      .query({
        villageId: missingVillageId,
      });

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe('VILLAGE_NOT_FOUND');
  });

  it.each(['EDITOR', 'ADMIN'])(
    'allows %s to create, update and delete facilities',
    async (roleCode) => {
      const { token } = await createSession(roleCode);
      const authorization = `Bearer ${token}`;

      const created = await request(app)
        .post(baseUrl)
        .set('Authorization', authorization)
        .send({
          villageId,
          nameAr: 'مركز صحي',
          nameEn: 'Health Center',
          category: 'HEALTHCARE',
          addressAr: 'وسط البلدة',
          contactPhone: '+970 2 123 4567',
        });

      expect(created.status).toBe(201);

      expect(created.body.data).toMatchObject({
        villageId,
        nameAr: 'مركز صحي',
        category: 'HEALTHCARE',
        addressAr: 'وسط البلدة',
        contactPhone: '+970 2 123 4567',
      });

      const facilityId = created.body.data.id;

      const updated = await request(app)
        .patch(`${baseUrl}/${facilityId}`)
        .set('Authorization', authorization)
        .send({
          category: 'COMMUNITY',
          description: 'Updated community center',
        });

      expect(updated.status).toBe(200);

      expect(updated.body.data).toMatchObject({
        category: 'COMMUNITY',
        description: 'Updated community center',
      });

      const stored = await Facility.findByPk(facilityId);

      expect(stored).not.toBeNull();
      expect(stored.category).toBe('COMMUNITY');
      expect(stored.villageId).toBe(villageId);

      const deleted = await request(app)
        .delete(`${baseUrl}/${facilityId}`)
        .set('Authorization', authorization);

      expect(deleted.status).toBe(204);

      expect(
        await Facility.count({
          where: { id: facilityId },
        }),
      ).toBe(0);
    },
  );

  it('rejects unauthenticated write operations', async () => {
    const facility = await createFacility(villageId);

    const responses = await Promise.all([
      request(app)
        .post(baseUrl)
        .send({
          villageId,
          nameAr: 'مركز صحي',
          category: 'HEALTHCARE',
        }),
      request(app)
        .patch(`${baseUrl}/${facility.id}`)
        .send({
          category: 'COMMUNITY',
        }),
      request(app)
        .delete(`${baseUrl}/${facility.id}`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.error.code)
        .toBe('UNAUTHORIZED');
    }

    const stored = await Facility.findByPk(facility.id);

    expect(stored).not.toBeNull();
    expect(stored.category).toBe('EDUCATION');
    expect(await Facility.count()).toBe(1);
  });

  it('rejects VIEWER write operations', async () => {
    const { token } = await createSession('VIEWER');
    const facility = await createFacility(villageId);
    const authorization = `Bearer ${token}`;

    const responses = await Promise.all([
      request(app)
        .post(baseUrl)
        .set('Authorization', authorization)
        .send({
          villageId,
          nameAr: 'مركز صحي',
          category: 'HEALTHCARE',
        }),
      request(app)
        .patch(`${baseUrl}/${facility.id}`)
        .set('Authorization', authorization)
        .send({
          category: 'COMMUNITY',
        }),
      request(app)
        .delete(`${baseUrl}/${facility.id}`)
        .set('Authorization', authorization),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    const stored = await Facility.findByPk(facility.id);

    expect(stored).not.toBeNull();
    expect(stored.category).toBe('EDUCATION');
    expect(await Facility.count()).toBe(1);
  });

  it('rejects invalid create data for EDITOR', async () => {
    const { token } = await createSession('EDITOR');

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({
        villageId,
        nameAr: 'English Only',
        category: 'INVALID',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code)
      .toBe('VALIDATION_ERROR');

    expect(await Facility.count()).toBe(0);
  });

  it('prevents changing the parent village', async () => {
    const { token } = await createSession('ADMIN');
    const facility = await createFacility(villageId);

    const otherVillageId = await createVillage(
      'سبسطية',
      'Sebastia',
    );

    const response = await request(app)
      .patch(`${baseUrl}/${facility.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        villageId: otherVillageId,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code)
      .toBe('VALIDATION_ERROR');

    const stored = await Facility.findByPk(facility.id);

    expect(stored.villageId).toBe(villageId);
  });

  it('applies role downgrades to existing access tokens', async () => {
    const { user, token } = await createSession('EDITOR');

    await User.update(
      { roleId: roleIds.VIEWER },
      { where: { id: user.id } },
    );

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({
        villageId,
        nameAr: 'مركز صحي',
        category: 'HEALTHCARE',
      });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(await Facility.count()).toBe(0);
  });

  it('rejects disabled users with existing access tokens', async () => {
    const { user, token } = await createSession('ADMIN');

    await User.update(
      { isActive: false },
      { where: { id: user.id } },
    );

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({
        villageId,
        nameAr: 'مركز صحي',
        category: 'HEALTHCARE',
      });

    expect(response.status).toBe(401);
    expect(response.body.error.code)
      .toBe('UNAUTHORIZED');

    expect(await Facility.count()).toBe(0);
  });

  it('isolates facility lists by village', async () => {
    const otherVillageId = await createVillage(
      'سبسطية',
      'Sebastia',
    );

    const facility = await createFacility(otherVillageId);

    const firstVillageList = await request(app)
      .get(baseUrl)
      .query({ villageId });

    const otherVillageList = await request(app)
      .get(baseUrl)
      .query({ villageId: otherVillageId });

    expect(firstVillageList.status).toBe(200);
    expect(firstVillageList.body.data).toHaveLength(0);

    expect(otherVillageList.status).toBe(200);
    expect(otherVillageList.body.data).toHaveLength(1);
    expect(otherVillageList.body.data[0].id)
      .toBe(facility.id);
  });

  it('cascades facility deletion when its village is deleted', async () => {
    const facility = await createFacility(villageId);

    const response = await request(app)
      .delete(`/api/v1/villages/${villageId}`)
      .set('Authorization', await adminAuth());

    expect(response.status).toBe(204);

    expect(
      await Facility.count({
        where: { id: facility.id },
      }),
    ).toBe(0);
  });
});
