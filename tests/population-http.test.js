const request = require('supertest');
const { bearer, actorOf } = require('./helpers/auth');
const { UniqueConstraintError } = require('sequelize');
const { app } = require('../src/app');
const { populationRepository } = require('../src/repositories/population.repository');
const { sourceRepository } = require('../src/repositories/source.repository');
const { villageRepository } = require('../src/repositories/village.repository');
const { sequelize } = require('../src/config/database');
const { auditService } = require('../src/services/audit.service');

// Repositories are stubbed, so stub the transaction runner and the audit writer too.
const stubTransactionsAndAudit = () => {
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  jest.spyOn(sequelize, 'transaction').mockImplementation((a, b) =>
    (typeof a === 'function' ? a : b)(transaction));
  return jest.spyOn(auditService, 'record').mockResolvedValue(undefined);
};

const base = '/api/v1/population';
const id = '11111111-1111-4111-8111-111111111111';
const villageId = '22222222-2222-4222-8222-222222222222';
const sourceId = '33333333-3333-4333-8333-333333333333';
const input = { villageId, sourceId, year: 1922, population: 750 };
const source = { id: sourceId, title: 'Census', url: null, reference: 'Archive 1922' };

describe('Population HTTP API', () => {
  let auditRecord;

  beforeEach(() => {
    auditRecord = stubTransactionsAndAudit();
    jest.spyOn(villageRepository, 'findEntityById').mockResolvedValue({ id: villageId });
    jest.spyOn(sourceRepository, 'findById').mockResolvedValue(source);
  });

  afterEach(() => jest.restoreAllMocks());

  it('creates a population record', async () => {
    jest.spyOn(populationRepository, 'create').mockResolvedValue({ ...input, id });
    const response = await request(app).post(base).set('Authorization', bearer()).send(input);
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ success: true, data: { ...input, id } });
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: actorOf('EDITOR'),
        action: 'CREATE',
        entityType: 'PopulationRecord',
        entityId: id,
      }),
      expect.anything(),
    );
  });

  it.each([{ year: 0 }, { year: 1.5 }, { population: -1 }, { population: 2_147_483_648 }])
    ('rejects out-of-range or non-integer input %#', async (changes) => {
      const response = await request(app).post(base).set('Authorization', bearer()).send({ ...input, ...changes });
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

  it.each([
    [villageRepository, 'findEntityById', 'VILLAGE_NOT_FOUND'],
    [sourceRepository, 'findById', 'SOURCE_NOT_FOUND'],
  ])('returns 404 for a missing linked entity %#', async (repository, method, code) => {
    repository[method].mockResolvedValue(null);
    const response = await request(app).post(base).set('Authorization', bearer()).send(input);
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe(code);
  });

  it('returns 404 for a village that does not exist', async () => {
    villageRepository.findEntityById.mockResolvedValue(null);
    const response = await request(app).get(`${base}/${villageId}`);
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('VILLAGE_NOT_FOUND');
  });

  it('returns chronological records with sources from the repository', async () => {
    const data = [{ ...input, source }, { ...input, source, year: 1931 }];
    const find = jest.spyOn(populationRepository, 'findByVillage').mockResolvedValue(data);
    const response = await request(app).get(`${base}/${villageId}`);
    expect(response.status).toBe(200);
    expect(find).toHaveBeenCalledWith(villageId);
    expect(response.body).toEqual({ success: true, data });
  });

  it('replaces a record', async () => {
    const replacement = { ...input, year: 1931, population: 900 };
    jest.spyOn(populationRepository, 'findById').mockResolvedValue({ id });
    const replace = jest.spyOn(populationRepository, 'replace')
      .mockResolvedValue({ id, ...replacement });
    const response = await request(app).put(`${base}/${id}`).set('Authorization', bearer()).send(replacement);
    expect(response.status).toBe(200);
    expect(replace).toHaveBeenCalledWith(
      id,
      replacement,
      expect.objectContaining({ transaction: expect.anything() }),
    );
    expect(response.body.data).toEqual({ id, ...replacement });
  });

  it('requires every field for PUT', async () => {
    const response = await request(app).put(`${base}/${id}`).set('Authorization', bearer()).send({ year: 1931 });
    expect(response.status).toBe(400);
  });

  it.each([
    [{ id, ...input }, 204],
    [null, 404],
  ])('deletes an existing record (%o) with %i', async (existing, status) => {
    jest.spyOn(populationRepository, 'findById').mockResolvedValue(existing);
    const remove = jest.spyOn(populationRepository, 'delete').mockResolvedValue(existing ? 1 : 0);
    const response = await request(app).delete(`${base}/${id}`).set('Authorization', bearer());
    expect(response.status).toBe(status);
    if (status === 204) {
      expect(response.text).toBe('');
      expect(auditRecord).toHaveBeenCalledWith(
        expect.objectContaining({ actor: actorOf('EDITOR'), action: 'DELETE', entityId: id }),
        expect.anything(),
      );
    } else {
      expect(response.body.error.code).toBe('POPULATION_RECORD_NOT_FOUND');
      expect(remove).not.toHaveBeenCalled();
    }
  });

  it('returns 409 for a duplicate', async () => {
    const parent = Object.assign(new Error('duplicate key'), {
      constraint: 'population_records_village_year_source_unique',
    });
    jest.spyOn(populationRepository, 'create').mockRejectedValue(new UniqueConstraintError({ parent }));
    const response = await request(app).post(base).set('Authorization', bearer()).send(input);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('POPULATION_RECORD_ALREADY_EXISTS');
  });
});
