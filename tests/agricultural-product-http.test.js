const mockAgriculturalProductService = {
  list: jest.fn(),
  getById: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

const mockAuthService = {
  register: jest.fn(),
  authenticateCredentials: jest.fn(),
  getProfile: jest.fn(),
};

jest.mock('../src/services/agricultural-product.service', () => ({
  agriculturalProductService: mockAgriculturalProductService,
}));

jest.mock('../src/services/auth.service', () => ({
  authService: mockAuthService,
}));

const request = require('supertest');
const { app } = require('../src/app');
const {
  AppError,
  NotFoundError,
} = require('../src/errors/app-error');
const { signAccessToken } = require('../src/utils/access-token');

const villageId = '11111111-1111-4111-8111-111111111111';
const productId = '33333333-3333-4333-8333-333333333333';
const userId = '55555555-5555-4555-8555-555555555555';

const baseUrl =
  `/api/v1/villages/${villageId}/agricultural-products`;

const product = {
  id: productId,
  villageId,
  nameAr: 'زيتون',
  nameEn: 'Olives',
  description: null,
};

const accessToken = () =>
  signAccessToken(userId, process.env.JWT_SECRET);

const authenticateAs = (role) => {
  mockAuthService.getProfile.mockResolvedValue({
    id: userId,
    email: 'user@example.com',
    role,
    isActive: true,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
  });
};

describe('Agricultural Product HTTP API', () => {
  beforeEach(() => {
    jest.resetAllMocks();

    mockAgriculturalProductService.list.mockResolvedValue({
      agriculturalProducts: [product],
      pagination: {
        page: 1,
        limit: 20,
        totalItems: 1,
        totalPages: 1,
      },
    });

    mockAgriculturalProductService.getById.mockResolvedValue(product);
    mockAgriculturalProductService.create.mockResolvedValue(product);
    mockAgriculturalProductService.update.mockResolvedValue(product);
    mockAgriculturalProductService.delete.mockResolvedValue(undefined);

    authenticateAs('VIEWER');
  });

  it('lists products using default pagination', async () => {
    const response = await request(app).get(baseUrl);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([product]);

    expect(mockAgriculturalProductService.list)
      .toHaveBeenCalledWith(villageId, {
        page: 1,
        limit: 20,
      });
  });

  it('passes validated pagination values', async () => {
    const response = await request(app)
      .get(`${baseUrl}?page=2&limit=5`);

    expect(response.status).toBe(200);

    expect(mockAgriculturalProductService.list)
      .toHaveBeenCalledWith(villageId, {
        page: 2,
        limit: 5,
      });
  });

  it('rejects invalid pagination', async () => {
    const response = await request(app)
      .get(`${baseUrl}?limit=101`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    expect(mockAgriculturalProductService.list)
      .not.toHaveBeenCalled();
  });

  it('rejects unsupported query fields', async () => {
    const response = await request(app)
      .get(`${baseUrl}?sort=unsafe`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('validates the village UUID', async () => {
    const response = await request(app).get(
      '/api/v1/villages/invalid/agricultural-products',
    );

    expect(response.status).toBe(400);
    expect(mockAgriculturalProductService.list)
      .not.toHaveBeenCalled();
  });

  it('retrieves a product by ID', async () => {
    const response = await request(app)
      .get(`${baseUrl}/${productId}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(product);

    expect(mockAgriculturalProductService.getById)
      .toHaveBeenCalledWith(villageId, productId);
  });

  it('rejects an invalid product UUID', async () => {
    const response = await request(app)
      .get(`${baseUrl}/invalid`);

    expect(response.status).toBe(400);

    expect(mockAgriculturalProductService.getById)
      .not.toHaveBeenCalled();
  });

  it('handles missing products consistently', async () => {
    mockAgriculturalProductService.getById
      .mockRejectedValueOnce(
        new NotFoundError(
          'Agricultural product not found',
          'AGRICULTURAL_PRODUCT_NOT_FOUND',
        ),
      );

    const response = await request(app)
      .get(`${baseUrl}/${productId}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe('AGRICULTURAL_PRODUCT_NOT_FOUND');
  });

  it('rejects unauthenticated write requests', async () => {
    const [created, updated, deleted] = await Promise.all([
      request(app).post(baseUrl).send({
        nameAr: 'زيتون',
      }),
      request(app).patch(`${baseUrl}/${productId}`).send({
        nameAr: 'زعتر',
      }),
      request(app).delete(`${baseUrl}/${productId}`),
    ]);

    for (const response of [created, updated, deleted]) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    }

    expect(mockAgriculturalProductService.create)
      .not.toHaveBeenCalled();
    expect(mockAgriculturalProductService.update)
      .not.toHaveBeenCalled();
    expect(mockAgriculturalProductService.delete)
      .not.toHaveBeenCalled();
  });

  it('rejects VIEWER write requests', async () => {
    authenticateAs('VIEWER');

    const token = accessToken();

    const [created, updated, deleted] = await Promise.all([
      request(app)
        .post(baseUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({ nameAr: 'زيتون' }),
      request(app)
        .patch(`${baseUrl}/${productId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ nameAr: 'زعتر' }),
      request(app)
        .delete(`${baseUrl}/${productId}`)
        .set('Authorization', `Bearer ${token}`),
    ]);

    for (const response of [created, updated, deleted]) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }

    expect(mockAgriculturalProductService.create)
      .not.toHaveBeenCalled();
    expect(mockAgriculturalProductService.update)
      .not.toHaveBeenCalled();
    expect(mockAgriculturalProductService.delete)
      .not.toHaveBeenCalled();
  });

  it('allows EDITOR to create a product', async () => {
    authenticateAs('EDITOR');

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({
        nameAr: 'زيتون',
        nameEn: 'Olives',
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(product);

    expect(mockAgriculturalProductService.create)
      .toHaveBeenCalledWith(villageId, {
        nameAr: 'زيتون',
        nameEn: 'Olives',
      }, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) });
  });

  it('allows ADMIN to create a product', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({
        nameAr: 'زيتون',
      });

    expect(response.status).toBe(201);

    expect(mockAgriculturalProductService.create)
      .toHaveBeenCalledWith(villageId, {
        nameAr: 'زيتون',
      }, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) });
  });

  it('allows EDITOR to update a product', async () => {
    authenticateAs('EDITOR');

    const response = await request(app)
      .patch(`${baseUrl}/${productId}`)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({
        description: 'Updated product',
      });

    expect(response.status).toBe(200);

    expect(mockAgriculturalProductService.update)
      .toHaveBeenCalledWith(
        villageId,
        productId,
        { description: 'Updated product' }, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) },
      );
  });

  it('allows ADMIN to delete a product', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .delete(`${baseUrl}/${productId}`)
      .set('Authorization', `Bearer ${accessToken()}`);

    expect(response.status).toBe(204);
    expect(response.body).toEqual({});

    expect(mockAgriculturalProductService.delete)
      .toHaveBeenCalledWith(villageId, productId, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) });
  });

  it('rejects invalid create data even for ADMIN', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({
        nameAr: 'Not Arabic',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    expect(mockAgriculturalProductService.create)
      .not.toHaveBeenCalled();
  });

  it('rejects invalid tokens for write operations', async () => {
    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', 'Bearer invalid.token.value')
      .send({ nameAr: 'زيتون' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');

    expect(mockAgriculturalProductService.create)
      .not.toHaveBeenCalled();
  });

  it('rejects disabled accounts even with a valid token', async () => {
    mockAuthService.getProfile.mockRejectedValueOnce(
      new AppError(
        'Authentication required',
        401,
        'UNAUTHORIZED',
      ),
    );

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({ nameAr: 'زيتون' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');

    expect(mockAgriculturalProductService.create)
      .not.toHaveBeenCalled();
  });
});
