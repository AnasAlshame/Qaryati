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
  AgriculturalProduct,
} = require('../../src/models');

const {
  hashPassword,
} = require('../../src/utils/password-hasher');

const governorateId =
  '22222222-2222-4222-8222-222222222222';

const roleIds = {
  ADMIN: '40000000-0000-4000-8000-000000000001',
  EDITOR: '40000000-0000-4000-8000-000000000002',
  VIEWER: '40000000-0000-4000-8000-000000000003',
};

const password = 'StrongIntegrationPassword2026!';

const makeSession = async (roleCode) => {
  const email = `${roleCode.toLowerCase()}@example.com`;

  const user = await User.create({
    email,
    passwordHash: await hashPassword(password),
    roleId: roleIds[roleCode],
  });

  const response = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });

  expect(response.status).toBe(200);
  expect(response.body.data.accessToken).toEqual(
    expect.any(String),
  );

  return {
    user,
    token: response.body.data.accessToken,
  };
};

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

const makeProduct = (villageId) =>
  AgriculturalProduct.create({
    villageId,
    nameAr: 'زيتون',
    nameEn: 'Olives',
    description: null,
  });

describe('Agriculture RBAC Integration', () => {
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

    villageId = await createVillage(
      'بيرزيت',
      'Birzeit',
    );

    baseUrl =
      `/api/v1/villages/${villageId}/agricultural-products`;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it.each(['EDITOR', 'ADMIN'])(
    'allows %s to create, update and delete products',
    async (roleCode) => {
      const { token } = await makeSession(roleCode);

      const created = await request(app)
        .post(baseUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({
          nameAr: 'زيتون',
          nameEn: 'Olives',
        });

      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({
        villageId,
        nameAr: 'زيتون',
        nameEn: 'Olives',
      });

      const productId = created.body.data.id;

      const updated = await request(app)
        .patch(`${baseUrl}/${productId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          description: 'Fresh harvest',
        });

      expect(updated.status).toBe(200);
      expect(updated.body.data.description)
        .toBe('Fresh harvest');

      const stored = await AgriculturalProduct.findByPk(
        productId,
      );

      expect(stored).not.toBeNull();
      expect(stored.description).toBe('Fresh harvest');

      const deleted = await request(app)
        .delete(`${baseUrl}/${productId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(deleted.status).toBe(204);

      expect(
        await AgriculturalProduct.count({
          where: { id: productId },
        }),
      ).toBe(0);
    },
  );

  it('blocks every write method for VIEWER', async () => {
    const { token } = await makeSession('VIEWER');
    const product = await makeProduct(villageId);

    const created = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({
        nameAr: 'زعتر',
        nameEn: 'Thyme',
      });

    const updated = await request(app)
      .patch(`${baseUrl}/${product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        description: 'Unauthorized change',
      });

    const deleted = await request(app)
      .delete(`${baseUrl}/${product.id}`)
      .set('Authorization', `Bearer ${token}`);

    for (const response of [created, updated, deleted]) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    const stored = await AgriculturalProduct.findByPk(
      product.id,
    );

    expect(stored).not.toBeNull();
    expect(stored.description).toBeNull();

    expect(
      await AgriculturalProduct.count({
        where: { villageId },
      }),
    ).toBe(1);
  });

  it('blocks unauthenticated write requests', async () => {
    const product = await makeProduct(villageId);

    const created = await request(app)
      .post(baseUrl)
      .send({ nameAr: 'زعتر' });

    const updated = await request(app)
      .patch(`${baseUrl}/${product.id}`)
      .send({ description: 'Not authorized' });

    const deleted = await request(app)
      .delete(`${baseUrl}/${product.id}`);

    for (const response of [created, updated, deleted]) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    }

    expect(
      await AgriculturalProduct.count({
        where: { villageId },
      }),
    ).toBe(1);
  });

  it('applies role downgrades to existing tokens', async () => {
    const { user, token } = await makeSession('EDITOR');

    await User.update(
      { roleId: roleIds.VIEWER },
      { where: { id: user.id } },
    );

    const denied = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({ nameAr: 'زيتون' });

    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');

    expect(await AgriculturalProduct.count()).toBe(0);
  });

  it('blocks disabled users with existing tokens', async () => {
    const { user, token } = await makeSession('ADMIN');

    await User.update(
      { isActive: false },
      { where: { id: user.id } },
    );

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({ nameAr: 'زيتون' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');

    expect(await AgriculturalProduct.count()).toBe(0);
  });

  it('prevents cross-village product modification', async () => {
    const { token } = await makeSession('ADMIN');

    const otherVillageId = await createVillage(
      'سبسطية',
      'Sebastia',
    );

    const product = await makeProduct(otherVillageId);

    const update = await request(app)
      .patch(`${baseUrl}/${product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        description: 'Wrong village',
      });

    const deletion = await request(app)
      .delete(`${baseUrl}/${product.id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(update.status).toBe(404);
    expect(deletion.status).toBe(404);

    const stored = await AgriculturalProduct.findByPk(
      product.id,
    );

    expect(stored).not.toBeNull();
    expect(stored.villageId).toBe(otherVillageId);
    expect(stored.description).toBeNull();
  });

  it('rejects invalid data for authorized users', async () => {
    const { token } = await makeSession('EDITOR');

    const invalid = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${token}`)
      .send({
        nameAr: 'English Only',
      });

    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code)
      .toBe('VALIDATION_ERROR');

    expect(await AgriculturalProduct.count()).toBe(0);
  });

  it('keeps public read endpoints accessible', async () => {
    const product = await makeProduct(villageId);

    const list = await request(app).get(baseUrl);

    const detail = await request(app)
      .get(`${baseUrl}/${product.id}`);

    expect(list.status).toBe(200);
    expect(detail.status).toBe(200);

    expect(list.body.data).toHaveLength(1);
    expect(detail.body.data.id).toBe(product.id);
  });
});
