const request = require('supertest');
const { bearer } = require('./helpers/auth');
const { app } = require('../src/app');
const { sourceRepository } = require('../src/repositories/source.repository');

describe('Sources HTTP API', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    { title: 'Online census', url: 'https://example.com/census', reference: null },
    { title: 'Print census', url: null, reference: 'Archive 1922' },
  ])('creates $title', async (input) => {
    jest.spyOn(sourceRepository, 'create').mockResolvedValue({ ...input, id: 'source-id' });
    const response = await request(app).post('/api/v1/sources').set('Authorization', bearer()).send(input);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ success: true, data: { ...input, id: 'source-id' } });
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

  it('lists sources', async () => {
    const data = [{ title: 'Census', reference: '1922' }];
    jest.spyOn(sourceRepository, 'findAll').mockResolvedValue(data);
    const response = await request(app).get('/api/v1/sources');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data });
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
