const mockHistoryService = { create: jest.fn(), getByVillage: jest.fn() };

jest.mock('../src/services/history.service', () => ({ historyService: mockHistoryService }));

const request = require('supertest');
const { app } = require('../src/app');
const { ConflictError, NotFoundError } = require('../src/errors/app-error');
const { bearer, actorOf, TEST_USERS } = require('./helpers/auth');

const TRUSTED_ACTOR = actorOf('EDITOR');

const villageId = '11111111-1111-4111-8111-111111111111';
const validEvent = {
  entryType: 'EVENT',
  villageId,
  title: 'Fixture event',
  startDate: { year: 1948, month: 5 },
};

describe('POST /api/v1/history authentication', () => {
  it('returns 401 without a trusted actor and never reaches the service', async () => {
    const response = await request(app).post('/api/v1/history').send(validEvent);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
    expect(mockHistoryService.create).not.toHaveBeenCalled();
  });

  it('returns 401 for an inactive account', async () => {    const response = await request(app).post('/api/v1/history').set('Authorization', bearer('INACTIVE_EDITOR')).send(validEvent);

    expect(response.status).toBe(401);
    expect(mockHistoryService.create).not.toHaveBeenCalled();
  });

  it('returns 403 for a VIEWER and never reaches the service', async () => {    const response = await request(app).post('/api/v1/history').set('Authorization', bearer('VIEWER')).send(validEvent);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Insufficient permissions' },
    });
    expect(mockHistoryService.create).not.toHaveBeenCalled();
  });

  it('allows an ADMIN to write', async () => {
    mockHistoryService.create.mockResolvedValue({ entryType: 'EVENT', id: 'event-1' });    const response = await request(app).post('/api/v1/history').set('Authorization', bearer('ADMIN')).send(validEvent);

    expect(response.status).toBe(201);
    expect(mockHistoryService.create).toHaveBeenCalledWith(validEvent, {
      id: TEST_USERS.ADMIN.id,
      role: 'ADMIN',
    });
  });

  it('keeps reads public', async () => {
    mockHistoryService.getByVillage.mockResolvedValue({
      history: { villageId, overview: null, events: [] },
      pagination: { page: 1, limit: 50, totalItems: 0, totalPages: 0 },
    });

    const response = await request(app).get(`/api/v1/history/${villageId}`);

    expect(response.status).toBe(200);
  });

  it('does not accept a client-supplied actor in the body', async () => {
    const response = await request(app)
      .post('/api/v1/history')
      .set('Authorization', bearer('EDITOR'))
      .send({ ...validEvent, actorId: 'someone-else' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/v1/history', () => {
  it('creates a timeline event and returns 201', async () => {
    mockHistoryService.create.mockResolvedValue({ entryType: 'EVENT', id: 'event-1' });

    const response = await request(app).post('/api/v1/history').set('Authorization', bearer('EDITOR')).send(validEvent);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ success: true, data: { entryType: 'EVENT', id: 'event-1' } });
    expect(mockHistoryService.create).toHaveBeenCalledWith(validEvent, TRUSTED_ACTOR);
  });

  it('creates an overview revision with trimmed text and sources', async () => {
    mockHistoryService.create.mockResolvedValue({ entryType: 'OVERVIEW', revision: 1 });

    const response = await request(app).post('/api/v1/history').set('Authorization', bearer('EDITOR')).send({
      entryType: 'OVERVIEW',
      villageId,
      summary: '  Fixture overview  ',
      sources: [{ title: 'Fixture book', year: 1985, url: 'https://example.org/book' }],
    });

    expect(response.status).toBe(201);
    expect(mockHistoryService.create).toHaveBeenCalledWith(
      {
        entryType: 'OVERVIEW',
        villageId,
        summary: 'Fixture overview',
        sources: [{ title: 'Fixture book', year: 1985, url: 'https://example.org/book' }],
      },
      TRUSTED_ACTOR,
    );
  });

  it.each([
    ['unknown entryType', { ...validEvent, entryType: 'NOTE' }, 'entryType'],
    ['invalid villageId', { ...validEvent, villageId: 'abc' }, 'villageId'],
    ['day without month', { ...validEvent, startDate: { year: 1948, day: 3 } }, 'startDate.day'],
    [
      'impossible day',
      { ...validEvent, startDate: { year: 1947, month: 2, day: 29 } },
      'startDate.day',
    ],
    ['year zero', { ...validEvent, startDate: { year: 0 } }, 'startDate.year'],
    ['future date', { ...validEvent, startDate: { year: 9999 } }, 'startDate'],
    ['string year', { ...validEvent, startDate: { year: '1948' } }, 'startDate.year'],
    [
      'end before start',
      { ...validEvent, startDate: { year: 1948 }, endDate: { year: 1947 } },
      'endDate',
    ],
    ['blank title', { ...validEvent, title: '   ' }, 'title'],
    ['unknown certainty', { ...validEvent, certainty: 'MAYBE' }, 'certainty'],
    ['source without title', { ...validEvent, sources: [{ author: 'x' }] }, 'sources.0.title'],
    [
      'non-http source url',
      { ...validEvent, sources: [{ title: 't', url: 'ftp://x.org' }] },
      'sources.0.url',
    ],
    [
      'overview with non-positive base revision',
      { entryType: 'OVERVIEW', villageId, summary: 's', baseRevision: 0 },
      'baseRevision',
    ],
    ['overview without summary', { entryType: 'OVERVIEW', villageId }, 'summary'],
  ])('rejects %s with VALIDATION_ERROR', async (_label, body, path) => {
    const response = await request(app).post('/api/v1/history').set('Authorization', bearer('EDITOR')).send(body);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.map((detail) => detail.path)).toContain(`body.${path}`);
    expect(mockHistoryService.create).not.toHaveBeenCalled();
  });

  it('returns revision conflicts in the standard error format', async () => {
    mockHistoryService.create.mockRejectedValue(
      new ConflictError('changed', 'OVERVIEW_REVISION_CONFLICT', {
        currentRevision: 2,
        baseRevision: 1,
      }),
    );

    const response = await request(app)
      .post('/api/v1/history')
      .set('Authorization', bearer('EDITOR'))
      .send({ entryType: 'OVERVIEW', villageId, summary: 's', baseRevision: 1 });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'OVERVIEW_REVISION_CONFLICT',
        message: 'changed',
        details: { currentRevision: 2, baseRevision: 1 },
      },
    });
  });
});

describe('GET /api/v1/history/:villageId', () => {
  it('returns the overview and timeline with pagination defaults', async () => {
    const history = { villageId, overview: null, events: [] };
    const pagination = { page: 1, limit: 50, totalItems: 0, totalPages: 0 };
    mockHistoryService.getByVillage.mockResolvedValue({ history, pagination });

    const response = await request(app).get(`/api/v1/history/${villageId}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: history, pagination });
    expect(mockHistoryService.getByVillage).toHaveBeenCalledWith(villageId, { page: 1, limit: 50 });
  });

  it.each([
    ['an invalid village id', '/api/v1/history/not-a-uuid'],
    ['an unknown query parameter', `/api/v1/history/${villageId}?sort=title`],
    ['a limit above 100', `/api/v1/history/${villageId}?limit=101`],
  ])('rejects %s', async (_label, path) => {
    const response = await request(app).get(path);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockHistoryService.getByVillage).not.toHaveBeenCalled();
  });

  it('returns 404 for a missing village', async () => {
    mockHistoryService.getByVillage.mockRejectedValue(
      new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND'),
    );

    const response = await request(app).get(`/api/v1/history/${villageId}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('VILLAGE_NOT_FOUND');
  });
});
