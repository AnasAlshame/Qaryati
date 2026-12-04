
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
  AgriculturalProduct,
} = require('../../src/models');

const governorateId =
  '22222222-2222-4222-8222-222222222222';

const missingVillageId =
  '99999999-9999-4999-8999-999999999999';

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

const createProduct = (villageId, nameAr, nameEn) =>
  AgriculturalProduct.create({
    villageId,
    nameAr,
    nameEn,
    description: null,
  });

describe('Agricultural Product Integration', () => {
  let villageId;

  beforeAll(async () => {
    assertPerson5TestEnvironment();

    initializeModels(sequelize);
    await connectDatabase();
    await verifyPerson5TestDatabase(sequelize);
  });

  beforeEach(async () => {
    await verifyPerson5TestDatabase(sequelize);

    await sequelize.query(
      'TRUNCATE TABLE "agricultural_products", ' +
      '"village_names", "villages", "governorates" CASCADE',
    );

    await Governorate.create({
      id: governorateId,
      nameAr: 'محافظة رام الله والبيرة',
      nameEn: 'Ramallah and Al-Bireh',
    });

    villageId = await createVillage('بيرزيت', 'Birzeit');
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('lists real database records with pagination', async () => {
    await createProduct(villageId, 'زيتون', 'Olives');
    await createProduct(villageId, 'زعتر', 'Thyme');

    const response = await request(app)
      .get(
        `/api/v1/villages/${villageId}/agricultural-products`,
      )
      .query({ page: 1, limit: 1 });

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 1,
      totalItems: 2,
      totalPages: 2,
    });
  });

  it('returns product details from PostgreSQL', async () => {
    const product = await createProduct(
      villageId,
      'زيتون',
      'Olives',
    );

    const response = await request(app).get(
      `/api/v1/villages/${villageId}/agricultural-products/${product.id}`,
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: product.id,
      villageId,
      nameAr: 'زيتون',
      nameEn: 'Olives',
    });
  });

  it('isolates products by village', async () => {
    const otherVillageId = await createVillage(
      'سبسطية',
      'Sebastia',
    );

    const product = await createProduct(
      otherVillageId,
      'تين',
      'Figs',
    );

    const listResponse = await request(app).get(
      `/api/v1/villages/${villageId}/agricultural-products`,
    );

    const detailResponse = await request(app).get(
      `/api/v1/villages/${villageId}/agricultural-products/${product.id}`,
    );

    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data).toHaveLength(0);

    expect(detailResponse.status).toBe(404);
    expect(detailResponse.body.error.code)
      .toBe('AGRICULTURAL_PRODUCT_NOT_FOUND');
  });

  it('returns 404 for an unknown village', async () => {
    const response = await request(app).get(
      `/api/v1/villages/${missingVillageId}/agricultural-products`,
    );

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe('VILLAGE_NOT_FOUND');
  });

  it('rejects blank Arabic names at the PostgreSQL constraint layer', async () => {
    const product = await createProduct(villageId, 'زيتون', 'Olives');

    await expect(
      sequelize.query(
        'UPDATE "agricultural_products" SET "name_ar" = :name ' +
          'WHERE "id" = :productId',
        {
          replacements: { name: '   ', productId: product.id },
        },
      ),
    ).rejects.toThrow();

    await product.reload();
    expect(product.nameAr).toBe('زيتون');
  });

  it('rejects blank optional English names at the PostgreSQL constraint layer', async () => {
    const product = await createProduct(villageId, 'زيتون', 'Olives');

    await expect(
      sequelize.query(
        'UPDATE "agricultural_products" SET "name_en" = :name ' +
          'WHERE "id" = :productId',
        {
          replacements: { name: '   ', productId: product.id },
        },
      ),
    ).rejects.toThrow();

    await product.reload();
    expect(product.nameEn).toBe('Olives');
  });

  it('removes dependent products when a village is deleted', async () => {
    const product = await createProduct(
      villageId,
      'زيتون',
      'Olives',
    );

    const response = await request(app)
      .delete(`/api/v1/villages/${villageId}`)
      .set('Authorization', await adminAuth());

    expect(response.status).toBe(204);

    const remaining = await AgriculturalProduct.count({
      where: { id: product.id },
    });

    expect(remaining).toBe(0);
  });
});
