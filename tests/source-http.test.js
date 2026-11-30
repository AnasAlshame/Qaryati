const request = require('supertest');
const { bearer, actorOf } = require('./helpers/auth');
const { app } = require('../src/app');
const { sourceRepository } = require('../src/repositories/source.repository');
const { sequelize } = require('../src/config/database');
const { auditService } = require('../src/services/audit.service');

// Repositories are stubbed, so stub the transaction runner and the audit writer too.
const stubTransactionsAndAudit = () => {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  jest.spyOn(sequelize, 'transaction').mockImplementation((a, b) =>
    (typeof a === 'function' ? a : b)(transaction));
  return jest.spyOn(auditService, 'record').mockResolvedValue(undefined);
};

describe('Sources HTTP API', () => {
  let auditRecord;

  beforeEach(() => {
    auditRecord = stubTransactionsAndAudit();
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    { title: 'Online census', url: 'https://example.com/census', reference: null },
    { title: 'Print census', url: null, reference: 'Archive 1922' },
  ])('creates $title', async (input) => {
    jest.spyOn(sourceRepository, 'create').mockResolvedValue({ ...input, id: 'source-id' });
    const response = await request(app).post('/api/v1/sources').set('Authorization', bearer()).send(input);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ success: true, data: { ...input, id: 'source-id' } });
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ actor: actorOf('EDITOR'), action: 'CREATE', entityType: 'Source' }),
      expect.anything(),
    );
  });

  it('rejects a source without a citation', async () => {
    const response = await request(app).post('/api/v1/sources').set('Authorization', bearer()).send({ title: 'Census' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns a structured validation error for a non-web citation URL', async () => {
    const response = await request(app).post('/api/v1/sources').set('Authorization', bearer())
      .send({ title: 'Census', url: 'mailto:archive@example.com' }).expect(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [expect.objectContaining({ path: 'body.url' })],
    });
  });

  it('lists sources with pagination and search', async () => {
    const data = [{ title: 'Census', reference: '1922' }];
    const findPage = jest.spyOn(sourceRepository, 'findPage').mockResolvedValue({ rows: data, count: 21 });
    const response = await request(app).get('/api/v1/sources?page=2&limit=10&search=cens');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data,
      pagination: { page: 2, limit: 10, totalItems: 21, totalPages: 3 },
    });
    expect(findPage).toHaveBeenCalledWith({ offset: 10, limit: 10, search: 'cens' });
  });

  it('rejects an oversized page size', async () => {
    await request(app).get('/api/v1/sources?limit=101').expect(400);
  });

  it.each([
    ['title', 'Census\u0000 title'],
    ['reference', 'Archive\u0000 record'],
    ['url', 'https://example.com/census\u0000page'],
  ])('rejects a NUL character in %s before saving', async (field, value) => {
    const create = jest.spyOn(sourceRepository, 'create').mockResolvedValue({});
    const response = await request(app).post('/api/v1/sources').set('Authorization', bearer())
      .send({ title: 'Census', reference: 'Archive 1922', [field]: value })
      .expect(400);

    expect(response.body.error.details).toContainEqual({
      path: `body.${field}`,
      message: 'Must not contain a NUL character',
    });
    expect(create).not.toHaveBeenCalled();
  });
});
