const mockVillage = {
  id: '11111111-1111-4111-8111-111111111111',
  currentNameAr: 'بيت لحم',
  currentNameEn: 'Bethlehem',
  nameOrigin: null,
  governorate: {
    id: '22222222-2222-4222-8222-222222222222',
    nameAr: 'بيت لحم',
    nameEn: 'Bethlehem',
  },
  names: [],
};

const mockVillageService = {
  create: jest.fn(),
  list: jest.fn(),
  getById: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

jest.mock('../src/services/village.service', () => ({
  villageService: mockVillageService,
}));

const request = require('supertest');
const { bearer, actorOf } = require('./helpers/auth');
const { app } = require('../src/app');
const { NotFoundError } = require('../src/errors/app-error');

describe('Village HTTP API', () => {
  beforeEach(() => {
    mockVillageService.create.mockResolvedValue(mockVillage);
    mockVillageService.list.mockResolvedValue({
      villages: [mockVillage],
      pagination: {
        page: 1,
        limit: 20,
        totalItems: 1,
        totalPages: 1,
      },
    });
    mockVillageService.getById.mockResolvedValue(mockVillage);
    mockVillageService.update.mockResolvedValue({ ...mockVillage, nameOrigin: 'Updated' });
    mockVillageService.delete.mockResolvedValue(undefined);
  });

  it('creates a village and returns 201', async () => {
    const body = {
      currentNameAr: 'بيت لحم',
      currentNameEn: 'Bethlehem',
      governorateId: '22222222-2222-4222-8222-222222222222',
    };

    const response = await request(app).post('/api/v1/villages').set('Authorization', bearer()).send(body);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ success: true, data: mockVillage });
    expect(mockVillageService.create).toHaveBeenCalledWith(body, actorOf('EDITOR'));
  });

  it('rejects a non-Arabic required name', async () => {
    const response = await request(app).post('/api/v1/villages').set('Authorization', bearer()).send({
      currentNameAr: 'Bethlehem',
      governorateId: '22222222-2222-4222-8222-222222222222',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockVillageService.create).not.toHaveBeenCalled();
  });

  it('lists villages', async () => {
    const response = await request(app).get('/api/v1/villages');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: [mockVillage],
      pagination: {
        page: 1,
        limit: 20,
        totalItems: 1,
        totalPages: 1,
      },
    });
    expect(mockVillageService.list).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      sort: 'name',
      order: 'asc',
    });
  });

  it('passes validated list options to the service', async () => {
    mockVillageService.list.mockResolvedValueOnce({
      villages: [],
      pagination: {
        page: 2,
        limit: 10,
        totalItems: 0,
        totalPages: 0,
      },
    });
    const governorateId = '22222222-2222-4222-8222-222222222222';

    const response = await request(app).get('/api/v1/villages').query({
      page: 2,
      limit: 10,
      search: 'birzeit',
      governorateId,
      sort: 'createdAt',
      order: 'desc',
    });

    expect(response.status).toBe(200);
    expect(mockVillageService.list).toHaveBeenCalledWith({
      page: 2,
      limit: 10,
      search: 'birzeit',
      governorateId,
      sort: 'createdAt',
      order: 'desc',
    });
  });

  it('rejects excessive limits and unsafe sort fields', async () => {
    const largeLimit = await request(app).get('/api/v1/villages?limit=101');
    const unsafeSort = await request(app).get(
      '/api/v1/villages?sort=id%3BDELETE%20FROM%20villages',
    );

    expect(largeLimit.status).toBe(400);
    expect(unsafeSort.status).toBe(400);
  });

  it('validates village UUID path parameters', async () => {
    const response = await request(app).get('/api/v1/villages/not-a-uuid');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockVillageService.getById).not.toHaveBeenCalled();
  });

  it('returns a village by id', async () => {
    const response = await request(app).get(`/api/v1/villages/${mockVillage.id}`);

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(mockVillage.id);
  });

  it('passes not-found errors through centralized handling', async () => {
    mockVillageService.getById.mockRejectedValueOnce(
      new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND'),
    );

    const response = await request(app).get(`/api/v1/villages/${mockVillage.id}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'VILLAGE_NOT_FOUND', message: 'Village not found' },
    });
  });

  it('partially updates a village', async () => {
    const response = await request(app)
      .patch(`/api/v1/villages/${mockVillage.id}`)
      .set('Authorization', bearer())
      .send({ nameOrigin: 'Updated' });

    expect(response.status).toBe(200);
    expect(mockVillageService.update).toHaveBeenCalledWith(mockVillage.id, {
      nameOrigin: 'Updated',
    }, actorOf('EDITOR'));
  });

  it('rejects an empty PATCH body', async () => {
    const response = await request(app)
      .patch(`/api/v1/villages/${mockVillage.id}`)
      .set('Authorization', bearer())
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockVillageService.update).not.toHaveBeenCalled();
  });

  it('deletes a village and returns 204', async () => {
    const response = await request(app).delete(`/api/v1/villages/${mockVillage.id}`).set('Authorization', bearer('ADMIN'));

    expect(response.status).toBe(204);
    expect(response.body).toEqual({});
    expect(mockVillageService.delete).toHaveBeenCalledWith(mockVillage.id, actorOf('ADMIN'));
  });
});
