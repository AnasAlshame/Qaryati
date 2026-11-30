const mockEconomicActivityService = {
  list: jest.fn(),
  getById: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

const mockAuthService = {
  getProfile: jest.fn(),
};

jest.mock('../src/services/economic-activity.service', () => ({
  economicActivityService: mockEconomicActivityService,
}));

jest.mock('../src/services/auth.service', () => ({
  authService: mockAuthService,
}));

const request = require('supertest');
const { app } = require('../src/app');
const { signAccessToken } = require('../src/utils/access-token');
const { NotFoundError } = require('../src/errors/app-error');

const villageId = '11111111-1111-4111-8111-111111111111';
const activityId = '33333333-3333-4333-8333-333333333333';
const userId = '55555555-5555-4555-8555-555555555555';

const baseUrl = `/api/v1/economy/${villageId}`;

const activity = {
  id: activityId,
  villageId,
  nameAr: 'صناعة الصابون',
  nameEn: 'Soap Production',
  sector: 'INDUSTRY',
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

describe('Economy HTTP API', () => {
  beforeEach(() => {
    jest.resetAllMocks();

    mockEconomicActivityService.list.mockResolvedValue({
      economicActivities: [activity],
      pagination: {
        page: 1,
        limit: 20,
        totalItems: 1,
        totalPages: 1,
      },
    });

    mockEconomicActivityService.getById.mockResolvedValue(activity);
    mockEconomicActivityService.create.mockResolvedValue(activity);
    mockEconomicActivityService.update.mockResolvedValue(activity);
    mockEconomicActivityService.delete.mockResolvedValue(undefined);

    authenticateAs('VIEWER');
  });

  it('lists public economic activities', async () => {
    const response = await request(app).get(baseUrl);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([activity]);

    expect(mockEconomicActivityService.list).toHaveBeenCalledWith(
      villageId,
      {
        page: 1,
        limit: 20,
      },
    );
  });

  it('passes pagination and sector filtering to the service', async () => {
    const response = await request(app)
      .get(`${baseUrl}?page=2&limit=5&sector=TRADE`);

    expect(response.status).toBe(200);

    expect(mockEconomicActivityService.list).toHaveBeenCalledWith(
      villageId,
      {
        page: 2,
        limit: 5,
        sector: 'TRADE',
      },
    );
  });

  it('rejects invalid economic sectors', async () => {
    const response = await request(app)
      .get(`${baseUrl}?sector=INVALID`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    expect(mockEconomicActivityService.list).not.toHaveBeenCalled();
  });

  it('rejects invalid village IDs', async () => {
    const response = await request(app)
      .get('/api/v1/economy/invalid');

    expect(response.status).toBe(400);
  });

  it('retrieves an activity by ID', async () => {
    const response = await request(app)
      .get(`${baseUrl}/${activityId}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(activity);
  });

  it('handles missing activities', async () => {
    mockEconomicActivityService.getById.mockRejectedValueOnce(
      new NotFoundError(
        'Economic activity not found',
        'ECONOMIC_ACTIVITY_NOT_FOUND',
      ),
    );

    const response = await request(app)
      .get(`${baseUrl}/${activityId}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code)
      .toBe('ECONOMIC_ACTIVITY_NOT_FOUND');
  });

  it('blocks unauthenticated write operations', async () => {
    const [created, updated, deleted] = await Promise.all([
      request(app)
        .post(baseUrl)
        .send({ nameAr: 'تجارة', sector: 'TRADE' }),
      request(app)
        .patch(`${baseUrl}/${activityId}`)
        .send({ sector: 'CRAFTS' }),
      request(app)
        .delete(`${baseUrl}/${activityId}`),
    ]);

    for (const response of [created, updated, deleted]) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    }

    expect(mockEconomicActivityService.create).not.toHaveBeenCalled();
    expect(mockEconomicActivityService.update).not.toHaveBeenCalled();
    expect(mockEconomicActivityService.delete).not.toHaveBeenCalled();
  });

  it('blocks VIEWER write operations', async () => {
    authenticateAs('VIEWER');
    const token = accessToken();

    const [created, updated, deleted] = await Promise.all([
      request(app)
        .post(baseUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({ nameAr: 'تجارة', sector: 'TRADE' }),
      request(app)
        .patch(`${baseUrl}/${activityId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ sector: 'CRAFTS' }),
      request(app)
        .delete(`${baseUrl}/${activityId}`)
        .set('Authorization', `Bearer ${token}`),
    ]);

    for (const response of [created, updated, deleted]) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('allows EDITOR to create an activity', async () => {
    authenticateAs('EDITOR');

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({
        nameAr: 'صناعة الصابون',
        sector: 'INDUSTRY',
      });

    expect(response.status).toBe(201);
    expect(mockEconomicActivityService.create).toHaveBeenCalledWith(
      villageId,
      {
        nameAr: 'صناعة الصابون',
        sector: 'INDUSTRY',
      }, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) },
    );
  });

  it('allows ADMIN to update an activity', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .patch(`${baseUrl}/${activityId}`)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({ sector: 'CRAFTS' });

    expect(response.status).toBe(200);
    expect(mockEconomicActivityService.update).toHaveBeenCalledWith(
      villageId,
      activityId,
      { sector: 'CRAFTS' }, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) },
    );
  });

  it('allows ADMIN to delete an activity', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .delete(`${baseUrl}/${activityId}`)
      .set('Authorization', `Bearer ${accessToken()}`);

    expect(response.status).toBe(204);
    expect(mockEconomicActivityService.delete).toHaveBeenCalledWith(
      villageId,
      activityId, { id: userId, role: expect.stringMatching(/^(ADMIN|EDITOR)$/) },
    );
  });

  it('rejects invalid create data for ADMIN', async () => {
    authenticateAs('ADMIN');

    const response = await request(app)
      .post(baseUrl)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({
        nameAr: 'English Only',
        sector: 'INVALID',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    expect(mockEconomicActivityService.create).not.toHaveBeenCalled();
  });

  it('rejects empty PATCH requests', async () => {
    authenticateAs('EDITOR');

    const response = await request(app)
      .patch(`${baseUrl}/${activityId}`)
      .set('Authorization', `Bearer ${accessToken()}`)
      .send({});

    expect(response.status).toBe(400);
    expect(mockEconomicActivityService.update).not.toHaveBeenCalled();
  });
});
