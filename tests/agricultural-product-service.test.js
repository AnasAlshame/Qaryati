const { createAudit, createDatabase } = require('./helpers/service-doubles');

const {
  AgriculturalProductService,
} = require('../src/services/agricultural-product.service');

const villageId = '11111111-1111-4111-8111-111111111111';
const productId = '33333333-3333-4333-8333-333333333333';

const makeProduct = (overrides = {}) => ({
  id: productId,
  villageId,
  nameAr: 'زيتون',
  nameEn: 'Olives',
  description: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
});

const buildSubject = () => {
  const audit = createAudit();
  const repository = {
    findVillageById: jest.fn().mockResolvedValue({ id: villageId }),
    findPageByVillage: jest.fn(),
    findById: jest.fn().mockResolvedValue(makeProduct()),
    createProduct: jest.fn(),
    updateProduct: jest.fn(),
    deleteProduct: jest.fn(),
  };

  repository.createProduct.mockImplementation(
    async (values) => makeProduct(values),
  );

  repository.updateProduct.mockImplementation(
    async (product, values) => ({ ...product, ...values }),
  );

  repository.deleteProduct.mockResolvedValue(1);

  return {
    service: new AgriculturalProductService(repository, audit, createDatabase()),
    repository,
    audit,
  };
};

describe('AgriculturalProductService', () => {
  it('lists products with correct pagination', async () => {
    const { service, repository } = buildSubject();

    repository.findPageByVillage.mockResolvedValue({
      rows: [makeProduct()],
      count: 13,
    });

    const result = await service.list(villageId, {
      page: 2,
      limit: 10,
    });

    expect(repository.findPageByVillage).toHaveBeenCalledWith(
      villageId,
      { offset: 10, limit: 10 },
    );

    expect(result.agriculturalProducts).toHaveLength(1);
    expect(result.pagination).toEqual({
      page: 2,
      limit: 10,
      totalItems: 13,
      totalPages: 2,
    });
  });

  it('rejects an unknown village', async () => {
    const { service, repository } = buildSubject();

    repository.findVillageById.mockResolvedValue(null);

    await expect(
      service.list(villageId, { page: 1, limit: 20 }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NOT_FOUND',
    });

    expect(repository.findPageByVillage).not.toHaveBeenCalled();
  });

  it('gets a product within its village', async () => {
    const { service, repository } = buildSubject();

    const result = await service.getById(villageId, productId);

    expect(result.id).toBe(productId);
    expect(repository.findById).toHaveBeenCalledWith(
      villageId,
      productId,
    );
  });

  it('rejects an unknown product', async () => {
    const { service, repository } = buildSubject();

    repository.findById.mockResolvedValue(null);

    await expect(
      service.getById(villageId, productId),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'AGRICULTURAL_PRODUCT_NOT_FOUND',
    });
  });

  it('creates a product with nullable defaults', async () => {
    const { service, repository } = buildSubject();

    const result = await service.create(villageId, {
      nameAr: 'زيتون',
    });

    expect(repository.createProduct).toHaveBeenCalledWith({
      villageId,
      nameAr: 'زيتون',
      nameEn: null,
      description: null,
    }, expect.objectContaining({ transaction: expect.anything() }));

    expect(result.villageId).toBe(villageId);
  });

  it('updates only requested fields', async () => {
    const { service, repository } = buildSubject();

    const result = await service.update(
      villageId,
      productId,
      { description: 'Local agricultural product' },
    );

    expect(repository.updateProduct).toHaveBeenCalledWith(
      expect.objectContaining({ id: productId }),
      { description: 'Local agricultural product' }, expect.objectContaining({ transaction: expect.anything() }),
    );

    expect(result.description).toBe('Local agricultural product');
  });

  it('rejects updating a missing product', async () => {
    const { service, repository } = buildSubject();

    repository.findById.mockResolvedValue(null);

    await expect(
      service.update(villageId, productId, {
        nameAr: 'زعتر',
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'AGRICULTURAL_PRODUCT_NOT_FOUND',
    });

    expect(repository.updateProduct).not.toHaveBeenCalled();
  });

  it('deletes only a product belonging to the village', async () => {
    const { service, repository } = buildSubject();

    await service.delete(villageId, productId);

    expect(repository.findById).toHaveBeenCalledWith(
      villageId,
      productId,
      expect.objectContaining({ transaction: expect.anything(), lock: 'UPDATE' }),
    );

    expect(repository.deleteProduct).toHaveBeenCalledWith(
      expect.objectContaining({ id: productId }), expect.objectContaining({ transaction: expect.anything() }),
    );
  });

  it('does not delete an unknown product', async () => {
    const { service, repository } = buildSubject();

    repository.findById.mockResolvedValue(null);

    await expect(
      service.delete(villageId, productId),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'AGRICULTURAL_PRODUCT_NOT_FOUND',
    });

    expect(repository.deleteProduct).not.toHaveBeenCalled();
  });
});
