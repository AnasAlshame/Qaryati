const mockHeritageService = { create: jest.fn(), listByVillage: jest.fn() };
const mockLandmarkService = { create: jest.fn(), listByVillage: jest.fn() };

jest.mock('../src/services/heritage.service', () => ({ heritageService: mockHeritageService }));
jest.mock('../src/services/landmark.service', () => ({ landmarkService: mockLandmarkService }));

const request = require('supertest');
const { app } = require('../src/app');
const { NotFoundError } = require('../src/errors/app-error');
const { bearer, actorOf, TEST_USERS } = require('./helpers/auth');

const TRUSTED_ACTOR = actorOf('EDITOR');

const villageId = '11111111-1111-4111-8111-111111111111';const pagination = { page: 1, limit: 20, totalItems: 0, totalPages: 0 };

const expectValidationError = (response, path) => {
  expect(response.status).toBe(400);
  expect(response.body.success).toBe(false);
  expect(response.body.error.code).toBe('VALIDATION_ERROR');
  if (path) {
    expect(response.body.error.details.map((detail) => detail.path)).toContain(path);
  }
};

describe('write endpoints require a trusted actor', () => {
  it.each([
    ['/api/v1/heritage', { villageId, category: 'FOOD', name: 'Fixture dish' }],
    ['/api/v1/landmarks', { villageId, type: 'SPRING', name: 'Fixture spring' }],
  ])('POST %s returns 401 without an authenticated user', async (path, body) => {
    const response = await request(app).post(path).send(body);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
    expect(mockHeritageService.create).not.toHaveBeenCalled();
    expect(mockLandmarkService.create).not.toHaveBeenCalled();
  });

  it.each([
    ['/api/v1/heritage', { villageId, category: 'FOOD', name: 'Fixture dish' }],
    ['/api/v1/landmarks', { villageId, type: 'SPRING', name: 'Fixture spring' }],
  ])('POST %s returns 403 for a VIEWER', async (path, body) => {    const response = await request(app).post(path).set('Authorization', bearer('VIEWER')).send(body);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(mockHeritageService.create).not.toHaveBeenCalled();
    expect(mockLandmarkService.create).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/heritage', () => {
  it('creates a heritage item and returns 201', async () => {
    mockHeritageService.create.mockResolvedValue({ id: 'heritage-1' });
    const body = {
      villageId,
      category: 'AGRICULTURAL_PRACTICE',
      name: 'Fixture terracing',
      description: 'Dry-stone terraces',
      sources: [{ title: 'Fixture survey', year: 1990 }],
    };

    const response = await request(app).post('/api/v1/heritage').set('Authorization', bearer('EDITOR')).send(body);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ success: true, data: { id: 'heritage-1' } });
    expect(mockHeritageService.create).toHaveBeenCalledWith(body, TRUSTED_ACTOR);
  });

  it.each([
    ['a landmark type used as a category', { villageId, category: 'SPRING', name: 'x' }, 'body.category'],
    ['an invalid village id', { villageId: 'abc', category: 'FOOD', name: 'x' }, 'body.villageId'],
    ['a blank name', { villageId, category: 'FOOD', name: '  ' }, 'body.name'],
    ['coordinates on a heritage item', { villageId, category: 'FOOD', name: 'x', coordinates: { latitude: 1, longitude: 1 } }, undefined],
    ['a client-supplied actor', { villageId, category: 'FOOD', name: 'x', actorId: 'someone' }, undefined],
    ['a source without title', { villageId, category: 'FOOD', name: 'x', sources: [{}] }, 'body.sources.0.title'],
  ])('rejects %s', async (_label, body, path) => {
    const response = await request(app).post('/api/v1/heritage').set('Authorization', bearer('EDITOR')).send(body);

    expectValidationError(response, path);
    expect(mockHeritageService.create).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/heritage/:villageId', () => {
  it('lists heritage with category filter and pagination defaults', async () => {
    mockHeritageService.listByVillage.mockResolvedValue({ items: [], pagination });

    const response = await request(app).get(`/api/v1/heritage/${villageId}?category=FOOD`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: [], pagination });
    expect(mockHeritageService.listByVillage).toHaveBeenCalledWith(villageId, {
      page: 1,
      limit: 20,
      category: 'FOOD',
    });
  });

  it.each([
    ['an invalid village id', '/api/v1/heritage/not-a-uuid'],
    ['an unknown category', `/api/v1/heritage/${villageId}?category=SPRING`],
    ['an unknown query parameter', `/api/v1/heritage/${villageId}?type=SPRING`],
  ])('rejects %s', async (_label, path) => {
    const response = await request(app).get(path);

    expectValidationError(response);
    expect(mockHeritageService.listByVillage).not.toHaveBeenCalled();
  });

  it('returns 404 for a missing village', async () => {
    mockHeritageService.listByVillage.mockRejectedValue(
      new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND'),
    );

    const response = await request(app).get(`/api/v1/heritage/${villageId}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('VILLAGE_NOT_FOUND');
  });
});

describe('POST /api/v1/landmarks', () => {
  it('creates a landmark with coordinates and returns 201', async () => {
    mockLandmarkService.create.mockResolvedValue({ id: 'landmark-1' });
    const body = {
      villageId,
      type: 'ARCHAEOLOGICAL_SITE',
      name: 'Fixture tell',
      historicalPeriod: 'Bronze Age',
      coordinates: { latitude: 31.9, longitude: 35.2 },
    };

    const response = await request(app).post('/api/v1/landmarks').set('Authorization', bearer('EDITOR')).send(body);

    expect(response.status).toBe(201);
    expect(mockLandmarkService.create).toHaveBeenCalledWith(body, TRUSTED_ACTOR);
  });

  it.each([
    ['a heritage category used as a type', { villageId, type: 'FOOD', name: 'x' }, 'body.type'],
    ['latitude out of range', { villageId, type: 'SPRING', name: 'x', coordinates: { latitude: 91, longitude: 35 } }, 'body.coordinates.latitude'],
    ['longitude out of range', { villageId, type: 'SPRING', name: 'x', coordinates: { latitude: 31, longitude: 181 } }, 'body.coordinates.longitude'],
    ['a missing longitude', { villageId, type: 'SPRING', name: 'x', coordinates: { latitude: 31 } }, 'body.coordinates.longitude'],
    ['string coordinates', { villageId, type: 'SPRING', name: 'x', coordinates: { latitude: '31', longitude: '35' } }, 'body.coordinates.latitude'],
  ])('rejects %s', async (_label, body, path) => {
    const response = await request(app).post('/api/v1/landmarks').set('Authorization', bearer('EDITOR')).send(body);

    expectValidationError(response, path);
    expect(mockLandmarkService.create).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/landmarks/:villageId', () => {
  it('lists landmarks with type filter', async () => {
    mockLandmarkService.listByVillage.mockResolvedValue({ landmarks: [], pagination });

    const response = await request(app).get(`/api/v1/landmarks/${villageId}?type=SPRING&page=1`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: [], pagination });
    expect(mockLandmarkService.listByVillage).toHaveBeenCalledWith(villageId, {
      page: 1,
      limit: 20,
      type: 'SPRING',
    });
  });

  it.each([
    ['an unknown landmark type', `/api/v1/landmarks/${villageId}?type=CASTLE`],
    ['a limit above 100', `/api/v1/landmarks/${villageId}?limit=500`],
  ])('rejects %s', async (_label, path) => {
    const response = await request(app).get(path);

    expectValidationError(response);
  });

  it('returns 404 for a missing village', async () => {
    mockLandmarkService.listByVillage.mockRejectedValue(
      new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND'),
    );

    const response = await request(app).get(`/api/v1/landmarks/${villageId}`);

    expect(response.status).toBe(404);
  });
});
