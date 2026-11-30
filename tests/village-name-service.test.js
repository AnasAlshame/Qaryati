const { createAudit, createDatabase } = require('./helpers/service-doubles');
const {
  VillageNameService,
} = require('../src/services/village-name.service');

const villageId = '11111111-1111-4111-8111-111111111111';
const nameId = '33333333-3333-4333-8333-333333333333';

const nameEntity = (overrides = {}) => ({
  id: nameId,
  villageId,
  name: 'Bayt Lahm',
  language: 'en',
  type: 'TRANSLITERATION',
  update: jest.fn(),
  destroy: jest.fn(),
  get() {
    return {
      id: this.id,
      villageId: this.villageId,
      name: this.name,
      language: this.language,
      type: this.type,
      ...overrides,
    };
  },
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
    findEntityById: jest.fn(),
    findManageableNames: jest.fn(),
    findManageableNameById: jest.fn(),
    findDuplicateName: jest.fn(),
    createName: jest.fn(),
    updateName: jest.fn(),
    deleteName: jest.fn(),
  };
  return {
    service: new VillageNameService(repository, database, audit),
    audit,
    repository,
    transaction,
  };
};

describe('VillageNameService', () => {
  it('lists names only after validating the village', async () => {
    const { service, repository } = buildSubject();
    repository.findEntityById.mockResolvedValue({ id: villageId });
    repository.findManageableNames.mockResolvedValue([nameEntity()]);

    const result = await service.list(villageId);

    expect(result).toHaveLength(1);
    expect(repository.findManageableNames).toHaveBeenCalledWith(villageId);
  });

  it('returns VILLAGE_NOT_FOUND for an unknown parent', async () => {
    const { service, repository } = buildSubject();
    repository.findEntityById.mockResolvedValue(null);

    await expect(service.list(villageId)).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NOT_FOUND',
    });
    expect(repository.findManageableNames).not.toHaveBeenCalled();
  });

  it('creates a name in a transaction', async () => {
    const { service, repository, transaction } = buildSubject();
    const input = { name: 'Bayt Lahm', language: 'en', type: 'TRANSLITERATION' };
    repository.findEntityById.mockResolvedValue({ id: villageId });
    repository.findDuplicateName.mockResolvedValue(null);
    repository.createName.mockResolvedValue(nameEntity());

    const result = await service.create(villageId, input);

    expect(repository.createName).toHaveBeenCalledWith(
      { villageId, ...input },
      { transaction },
    );
    expect(result.type).toBe('TRANSLITERATION');
  });

  it('rejects a duplicate name', async () => {
    const { service, repository } = buildSubject();
    repository.findEntityById.mockResolvedValue({ id: villageId });
    repository.findDuplicateName.mockResolvedValue(nameEntity());

    await expect(
      service.create(villageId, {
        name: 'Bayt Lahm',
        language: 'en',
        type: 'TRANSLITERATION',
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'VILLAGE_NAME_ALREADY_EXISTS',
    });
    expect(repository.createName).not.toHaveBeenCalled();
  });

  it('requires the name to belong to the village on update', async () => {
    const { service, repository } = buildSubject();
    repository.findEntityById.mockResolvedValue({ id: villageId });
    repository.findManageableNameById.mockResolvedValue(null);

    await expect(
      service.update(villageId, nameId, { type: 'FORMER' }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NAME_NOT_FOUND',
    });
  });

  it('checks the effective updated values for duplicates', async () => {
    const { service, repository } = buildSubject();
    const entity = nameEntity();
    repository.findEntityById.mockResolvedValue({ id: villageId });
    repository.findManageableNameById.mockResolvedValue(entity);
    repository.findDuplicateName.mockResolvedValue(null);
    repository.updateName.mockResolvedValue(
      nameEntity({ type: 'HISTORICAL' }),
    );

    const result = await service.update(villageId, nameId, {
      type: 'HISTORICAL',
    });

    expect(repository.findDuplicateName).toHaveBeenCalledWith(
      villageId,
      { name: 'Bayt Lahm', language: 'en', type: 'HISTORICAL' },
      expect.objectContaining({ excludeNameId: nameId }),
    );
    expect(result.type).toBe('HISTORICAL');
  });

  it('deletes only a manageable name belonging to the village', async () => {
    const { service, repository, transaction } = buildSubject();
    const entity = nameEntity();
    repository.findEntityById.mockResolvedValue({ id: villageId });
    repository.findManageableNameById.mockResolvedValue(entity);

    await service.delete(villageId, nameId);

    expect(repository.deleteName).toHaveBeenCalledWith(entity, { transaction });
  });
});
