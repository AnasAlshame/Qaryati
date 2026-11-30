const mockFacilityService = {
  list: jest.fn(),
  getById: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

const mockAuthService = {
  getProfile: jest.fn(),
};

jest.mock('../src/services/facility.service', () => ({
  facilityService: mockFacilityService,
}));

jest.mock('../src/services/auth.service', () => ({
  authService: mockAuthService,
}));

const request = require('supertest');
const { app } = require('../src/app');
const { signAccessToken } = require('../src/utils/access-token');
const { NotFoundError } = require('../src/errors/app-error');

const villageId = '11111111-1111-4111-8111-111111111111';
const facilityId = '33333333-3333-4333-8333-333333333333';
const userId = '55555555-5555-4555-8555-555555555555';

const baseUrl = '/api/v1/facilities';

const facility = {
  id: facilityId,
  villageId,
  nameAr: 'مدرسة بيرزيت',
  nameEn: 'Birzeit School',
  category: 'EDUCATION',
  description: null,
  addressAr: null,
  contactPhone: null,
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

describe('Facility HTTP API', () => {
  beforeEach(() => {
    jest.resetAllMocks();

    mockFacilityService.list.mockResolvedValue({
      facilities: [facility],
      pagination: {
        page: 1,
        limit: 20,
        totalItems: 1,
        totalPages: 1,
      },
    });

    mockFacilityService.getById.mockResolvedValue(facility);
    mockFacilityService.create.mockResolvedValue(facility);
    mockFacilityService.update.mockResolvedValue(facility);
    mockFacilityService.delete.mockResolvedValue(undefined);

    authenticateAs('VIEWER');
  });

  it('lists facilities for a village', async () => {
    const response = await request(app)
      .get(baseUrl)
      .query({ villageId });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([facility]);

    expect(mockFacilityService.list).toHaveBeenCalledWith({
      villageId,
      page: 1,
      limit: 20,
    });
  });

  it('supports pagination and category filtering', async () => {
    const response = await request(app)
      .get(baseUrl)
      .query({
        villageId,
        page: 2,
        limit: 5,
        category: 'EDUCATION',
      });

    expect(response.status).toBe(200);

    expect(mockFacilityService.list).toHaveBeenCalledWith({
      villageId,
      page: 2,
      limit: 5,
      category: 'EDUCATION',
    });
  });

  it('requires a valid village ID for listing', async () => {
    const missing = await request(app).get(baseUrl);

    const invalid = await request(app)
      .get(baseUrl)
      .query({ villageId: 'invalid' });

    expect(missing.status).toBe(400);
    expect(invalid.status).toBe(400);
    expect(mockFacilityService.list).not.toHaveBeenCalled();
  });

  it('rejects invalid categories and pagination', async () => {
    const invalidCategory = await request(app)
      .get(baseUrl)
      .query({ villageId, category: 'INVALID' });

    const invalidLimit = await request(app)
      .get(baseUrl)
      .query({ villageId, limit: 101 });

    expect(invalidCategory.status).toBe(400);
    expect(invalidLimit.status).toBe(400);
  });

  it('retrieves a facility by ID', async () => {
    const response = await request(app)
      .get(`${baseUrl}/${facilityId}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(facility);

    expect(mockFacilityService.getById)
      .toHaveBeenCalledWith(facilityId);
  });

  it('handles unknown facilities', async () => {
    mockFacilityService.getById.mockRejectedValueOnce(
      new NotFoundError(
        'Facility not found',
        'FACILITY_NOT_FOUND',
      ),
    );

    const response = await request(app)
      .get(`${baseUrl}/${facilityId}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('FACILITY_NOT_FOUND');
  });

  it('rejects unauthenticated write requests', async () => {
    const responses = await Promise.all([
      request(app).post(baseUrl).send({
        villageId,
        nameAr: 'مركز صحي',
        category: 'HEALTHCARE',
      }),
      request(app)
        .patch(`${baseUrl}/${facilityId}`)
        .send({ category: 'COMMUNITY' }),
      request(app).delete(`${baseUrl}/${facilityId}`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    }

    expect(mockFacilityService.create).not.toHaveBeenCalled();
    expect(mockFacilityService.update).not.toHaveBeenCalled();
    expect(mockFacilityService.delete).not.toHaveBeenCalled();
  });

  it('rejects VIEWER write requests', async () => {
    authenticateAs('VIEWER');

    const token = accessToken();

    const responses = await Promise.all([
      request(app)
        .post(baseUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({
          villageId,
          nameAr: 'مركز صحي',
          category: 'HEALTHCARE',
        }),
      request(app)
        .patch(`${baseUrl}/${facilityId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ category: 'COMMUNITY' }),
      request(app)
        .delete(`${baseUrl}/${facilityId}`)
        .set('Authorization', `Bearer ${token}`),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('allows EDITOR to create a facility', async () => {
    authenticateAs('EDITOR');

    const body = {
      villageId,
      nameAr: 'مدرسة بيرزيت',
      category: 'EDUCATION',
    };

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send(body);

    expect(response.status).toBe(201);
    expect(mockFacilityService.create)
      .toHaveBeenCalledWith(body, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) });
  });

  it('allows ADMIN to update a facility', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .patch(`${baseUrl}/${facilityId}`)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({ category: 'COMMUNITY' });

    expect(response.status).toBe(200);

    expect(mockFacilityService.update)
      .toHaveBeenCalledWith(
        facilityId,
        { category: 'COMMUNITY' }, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) },
      );
  });

  it('allows ADMIN to delete a facility', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .delete(`${baseUrl}/${facilityId}`)
      .set('Authorization', `Bearer ${accessToken()}`);

    expect(response.status).toBe(204);

    expect(mockFacilityService.delete)
      .toHaveBeenCalledWith(facilityId, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) });
  });

  it('rejects invalid create data for ADMIN', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({
        villageId,
        nameAr: 'English Only',
        category: 'INVALID',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    expect(mockFacilityService.create).not.toHaveBeenCalled();
  });

  it('prevents reassigning a facility to another village', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .patch(`${baseUrl}/${facilityId}`)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({
        villageId,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    expect(mockFacilityService.update).not.toHaveBeenCalled();
  });

  it('rejects empty PATCH requests', async () => {
    authenticateAs('EDITOR');

    const response = await request(app)
      .patch(`${baseUrl}/${facilityId}`)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({});

    expect(response.status).toBe(400);
    expect(mockFacilityService.update).not.toHaveBeenCalled();
  });
});
