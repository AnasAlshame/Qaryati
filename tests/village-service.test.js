const { createAudit, createDatabase } = require('./helpers/service-doubles');
const {
  VillageService,
} = require('../src/services/village.service');

const governorateId = '22222222-2222-4222-8222-222222222222';
const villageId = '11111111-1111-4111-8111-111111111111';

const detailedVillage = (overrides = {}) => ({
  get: () => ({
    id: villageId,
    nameOrigin: null,
    governorateId,
    governorate: { id: governorateId, nameAr: 'بيت لحم', nameEn: 'Bethlehem' },
    names: [
      { id: 'a', name: 'بيت لحم', language: 'ar', type: 'CURRENT' },
      { id: 'b', name: 'Bethlehem', language: 'en', type: 'CURRENT' },
    ],
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  }),
});

const buildSubject = () => {
  const audit = createAudit();
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const database = {
    transaction: jest.fn((options, callback) => {
      if (typeof options === 'function') return options(transaction);
      return callback(transaction);
    }),
  };
  const repository = {
    findGovernorateById: jest.fn(),
    findDuplicateByArabicName: jest.fn(),
    createVillage: jest.fn(),
    createNames: jest.fn(),
    findById: jest.fn(),
    findAll: jest.fn(),
    findPage: jest.fn(),
    findEntityById: jest.fn(),
    findCurrentName: jest.fn(),
    updateVillage: jest.fn(),
    upsertCurrentName: jest.fn(),
    deleteCurrentName: jest.fn(),
    deleteVillage: jest.fn(),
    countDependents: jest.fn().mockResolvedValue({ villageNames: 1, populationRecords: 3 }),
  };

  return {
    service: new VillageService(repository, database, audit),
    audit,
    repository,
    database,
    transaction,
  };
};

describe('VillageService', () => {
  it('calculates pagination and delegates one page query to the repository', async () => {
    const { service, repository } = buildSubject();
    repository.findPage.mockResolvedValue({
      rows: [detailedVillage()],
      count: 45,
    });

    const result = await service.list({
      page: 2,
      limit: 20,
      search: 'بيت',
      governorateId,
      sort: 'name',
      order: 'asc',
    });

    expect(repository.findPage).toHaveBeenCalledWith({
      offset: 20,
      limit: 20,
      search: 'بيت',
      governorateId,
      sort: 'name',
      order: 'asc',
    });
    expect(result.villages).toHaveLength(1);
    expect(result.pagination).toEqual({
      page: 2,
      limit: 20,
      totalItems: 45,
      totalPages: 3,
    });
  });

  it('creates the village and its current names in one transaction', async () => {
    const { service, repository, database, transaction } = buildSubject();
    repository.findGovernorateById.mockResolvedValue({ id: governorateId });
    repository.findDuplicateByArabicName.mockResolvedValue(null);
    repository.createVillage.mockResolvedValue({ id: villageId });
    repository.createNames.mockResolvedValue([]);
    repository.findById.mockResolvedValue(detailedVillage());

    const result = await service.create({
      currentNameAr: 'بيت لحم',
      currentNameEn: 'Bethlehem',
      governorateId,
    });

    expect(database.transaction).toHaveBeenCalledTimes(1);
    expect(repository.createVillage).toHaveBeenCalledWith(
      { governorateId, localAuthorityId: null, nameOrigin: null },
      { transaction },
    );
    expect(repository.createNames).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ language: 'ar', type: 'CURRENT' }),
        expect.objectContaining({ language: 'en', type: 'CURRENT' }),
      ]),
      { transaction },
    );
    expect(result.currentNameAr).toBe('بيت لحم');
  });

  it('rejects an unknown governorate', async () => {
    const { service, repository } = buildSubject();
    repository.findGovernorateById.mockResolvedValue(null);

    await expect(
      service.create({ currentNameAr: 'بيت لحم', governorateId }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'GOVERNORATE_NOT_FOUND',
    });
    expect(repository.createVillage).not.toHaveBeenCalled();
  });

  it('rejects a duplicate Arabic name in the same governorate', async () => {
    const { service, repository } = buildSubject();
    repository.findGovernorateById.mockResolvedValue({ id: governorateId });
    repository.findDuplicateByArabicName.mockResolvedValue({ id: 'duplicate' });

    await expect(
      service.create({ currentNameAr: 'بيت لحم', governorateId }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'VILLAGE_ALREADY_EXISTS',
    });
    expect(repository.createVillage).not.toHaveBeenCalled();
  });

  it('throws VILLAGE_NOT_FOUND for an unknown village', async () => {
    const { service, repository } = buildSubject();
    repository.findById.mockResolvedValue(null);

    await expect(service.getById(villageId)).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NOT_FOUND',
    });
  });

  it('updates names and scalar fields in one transaction', async () => {
    const { service, repository, transaction } = buildSubject();
    const entity = { id: villageId, governorateId };
    repository.findEntityById.mockResolvedValue(entity);
    repository.findDuplicateByArabicName.mockResolvedValue(null);
    repository.findById.mockResolvedValue(
      detailedVillage({ nameOrigin: 'New origin' }),
    );

    const result = await service.update(villageId, {
      currentNameAr: 'بيت لحم الجديدة',
      currentNameEn: null,
      nameOrigin: 'New origin',
    });

    expect(repository.updateVillage).toHaveBeenCalledWith(
      entity,
      { nameOrigin: 'New origin' },
      { transaction },
    );
    expect(repository.upsertCurrentName).toHaveBeenCalledWith(
      villageId,
      'ar',
      'بيت لحم الجديدة',
      { transaction },
    );
    expect(repository.deleteCurrentName).toHaveBeenCalledWith(
      villageId,
      'en',
      { transaction },
    );
    expect(result.nameOrigin).toBe('New origin');
  });

  it('deletes an existing village in a transaction and audits the cascaded rows', async () => {
    const { service, repository, transaction, audit } = buildSubject();
    const entity = { id: villageId };
    repository.findEntityById.mockResolvedValue(entity);
    const actor = { id: 'a0000000-0000-4000-8000-0000000000ad', role: 'ADMIN' };

    await service.delete(villageId, actor);

    expect(repository.countDependents).toHaveBeenCalledWith(villageId, { transaction });
    expect(repository.deleteVillage).toHaveBeenCalledWith(entity, { transaction });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actor,
        action: 'DELETE',
        entityType: 'Village',
        before: expect.objectContaining({ cascaded: { villageNames: 1, populationRecords: 3 } }),
      }),
      transaction,
    );
  });
});
