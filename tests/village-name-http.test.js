const mockVillageNameService = {
  list: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

jest.mock('../src/services/village-name.service', () => ({
  villageNameService: mockVillageNameService,
}));

const request = require('supertest');
const { bearer, actorOf } = require('./helpers/auth');
const { app } = require('../src/app');

const villageId = '11111111-1111-4111-8111-111111111111';
const nameId = '33333333-3333-4333-8333-333333333333';
const nameRecord = {
  id: nameId,
  villageId,
  name: 'Bayt Lahm',
  language: 'en',
  type: 'TRANSLITERATION',
};

describe('Village Names HTTP API', () => {
  beforeEach(() => {
    mockVillageNameService.list.mockResolvedValue([nameRecord]);
    mockVillageNameService.create.mockResolvedValue(nameRecord);
    mockVillageNameService.update.mockResolvedValue({
      ...nameRecord,
      type: 'HISTORICAL',
    });
    mockVillageNameService.delete.mockResolvedValue(undefined);
  });

  it('lists manageable names for a village', async () => {
    const response = await request(app).get(`/api/v1/villages/${villageId}/names`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: [nameRecord] });
    expect(mockVillageNameService.list).toHaveBeenCalledWith(villageId);
  });

  it('creates a village name and returns 201', async () => {
    const body = {
      name: 'Bayt Lahm',
      language: 'en',
      type: 'TRANSLITERATION',
    };
    const response = await request(app)
      .post(`/api/v1/villages/${villageId}/names`)
      .set('Authorization', bearer())
      .send(body);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ success: true, data: nameRecord });
    expect(mockVillageNameService.create).toHaveBeenCalledWith(villageId, body, actorOf('EDITOR'));
  });

  it('rejects CURRENT because it is owned by Village CRUD', async () => {
    const response = await request(app)
      .post(`/api/v1/villages/${villageId}/names`)
      .set('Authorization', bearer())
      .send({ name: 'Bethlehem', language: 'en', type: 'CURRENT' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockVillageNameService.create).not.toHaveBeenCalled();
  });

  it('rejects invalid language codes', async () => {
    const response = await request(app)
      .post(`/api/v1/villages/${villageId}/names`)
      .set('Authorization', bearer())
      .send({ name: 'Bethlehem', language: 'english', type: 'ALTERNATIVE' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('partially updates a village name', async () => {
    const response = await request(app)
      .patch(`/api/v1/villages/${villageId}/names/${nameId}`)
      .set('Authorization', bearer())
      .send({ type: 'HISTORICAL' });

    expect(response.status).toBe(200);
    expect(mockVillageNameService.update).toHaveBeenCalledWith(
      villageId,
      nameId,
      { type: 'HISTORICAL' }, actorOf('EDITOR'),
    );
  });

  it('validates both nested UUIDs', async () => {
    const response = await request(app)
      .patch(`/api/v1/villages/${villageId}/names/not-a-uuid`)
      .set('Authorization', bearer())
      .send({ type: 'FORMER' });

    expect(response.status).toBe(400);
    expect(mockVillageNameService.update).not.toHaveBeenCalled();
  });

  it('deletes a village name and returns 204', async () => {
    const response = await request(app).delete(
      `/api/v1/villages/${villageId}/names/${nameId}`,
    ).set('Authorization', bearer());

    expect(response.status).toBe(204);
    expect(mockVillageNameService.delete).toHaveBeenCalledWith(villageId, nameId, actorOf('EDITOR'));
  });
});
