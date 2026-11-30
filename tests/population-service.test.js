const { createAudit, createDatabase } = require('./helpers/service-doubles');
const { UniqueConstraintError } = require('sequelize');
const { PopulationService } = require('../src/services/population.service');

const input = { villageId: 'village', sourceId: 'source', year: 1922, population: 750 };

describe('PopulationService', () => {
  let repository;
  let villages;
  let sources;
  let service;
  let audit;

  beforeEach(() => {
    repository = {
      create: jest.fn(), findById: jest.fn().mockResolvedValue({ id: 'record' }),
      replace: jest.fn(), delete: jest.fn(),
    };
    villages = { findEntityById: jest.fn().mockResolvedValue({ id: 'village' }) };
    sources = { findById: jest.fn().mockResolvedValue({ id: 'source' }) };
    audit = createAudit();
    service = new PopulationService(repository, villages, sources, audit, createDatabase());
  });

  it('requires an existing village', async () => {
    villages.findEntityById.mockResolvedValue(null);
    await expect(service.create(input)).rejects.toMatchObject({ code: 'VILLAGE_NOT_FOUND' });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('requires an existing source', async () => {
    sources.findById.mockResolvedValue(null);
    await expect(service.create(input)).rejects.toMatchObject({ code: 'SOURCE_NOT_FOUND' });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('rejects updates to an unknown record', async () => {
    repository.findById.mockResolvedValue(null);
    await expect(service.update('record', input))
      .rejects.toMatchObject({ code: 'POPULATION_RECORD_NOT_FOUND' });
  });

  it.each([
    ['create', (service) => service.create(input)],
    ['replace', (service) => service.update('record', input)],
  ])('maps a PostgreSQL duplicate on %s to 409', async (method, call) => {
    const parent = Object.assign(new Error('duplicate key'), {
      constraint: 'population_records_village_year_source_unique',
    });
    repository[method].mockRejectedValue(new UniqueConstraintError({ parent }));
    await expect(call(service))
      .rejects.toMatchObject({ statusCode: 409, code: 'POPULATION_RECORD_ALREADY_EXISTS' });
  });
});
