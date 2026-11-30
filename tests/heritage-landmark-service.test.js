const { HeritageService } = require('../src/services/heritage.service');
const { LandmarkService } = require('../src/services/landmark.service');

const villageId = '11111111-1111-4111-8111-111111111111';
const actor = { id: 'fixture-editor-0001', role: 'EDITOR' };
const now = new Date('2026-01-01T00:00:00.000Z');
const asRecord = (plain) => ({ ...plain, get: () => plain });

const buildDeps = () => {
  const transaction = { LOCK: { KEY_SHARE: 'KEY_SHARE' } };
  return {
    transaction,
    database: { transaction: jest.fn((callback) => callback(transaction)) },
    audit: { record: jest.fn().mockResolvedValue(undefined) },
    repository: {
      findVillageById: jest.fn().mockResolvedValue({ id: villageId }),
      findDuplicate: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      findPage: jest.fn(),
    },
  };
};

describe('HeritageService', () => {
  const heritagePlain = {
    id: 'heritage-1',
    villageId,
    category: 'CRAFT',
    name: 'Fixture embroidery',
    description: null,
    sources: [{ title: 'Fixture source' }],
    createdAt: now,
    updatedAt: now,
  };

  it('creates a heritage item with sources and audits it in the same transaction', async () => {
    const { repository, database, audit, transaction } = buildDeps();
    repository.create.mockResolvedValue(asRecord(heritagePlain));
    const service = new HeritageService(repository, database, audit);

    const result = await service.create(
      {
        villageId,
        category: 'CRAFT',
        name: 'Fixture embroidery',
        sources: [{ title: 'Fixture source' }],
      },
      actor,
    );

    expect(audit.record).toHaveBeenCalledWith(
      {
        actor,
        action: 'CREATE',
        entityType: 'HeritageItem',
        entityId: 'heritage-1',
        villageId,
        before: null,
        after: heritagePlain,
      },
      transaction,
    );

    expect(result).toEqual(heritagePlain);
    expect(repository.findVillageById).toHaveBeenCalledWith(villageId, {
      transaction,
      lock: 'KEY_SHARE',
    });
    expect(repository.create).toHaveBeenCalledWith(
      {
        villageId,
        category: 'CRAFT',
        name: 'Fixture embroidery',
        description: null,
        sources: [{ title: 'Fixture source' }],
      },
      { transaction },
    );
  });

  it('rejects duplicates per village and category', async () => {
    const { repository, database, audit } = buildDeps();
    repository.findDuplicate.mockResolvedValue({ id: 'heritage-existing' });
    const service = new HeritageService(repository, database, audit);

    await expect(
      service.create({ villageId, category: 'FOOD', name: 'Fixture dish' }, actor),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'HERITAGE_ITEM_ALREADY_EXISTS',
      details: { existingHeritageItemId: 'heritage-existing' },
    });
    expect(repository.create).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('propagates audit failures so the transaction rolls back', async () => {
    const { repository, database, audit } = buildDeps();
    repository.create.mockResolvedValue(asRecord(heritagePlain));
    audit.record.mockRejectedValue(new Error('audit store unavailable'));
    const service = new HeritageService(repository, database, audit);

    await expect(
      service.create({ villageId, category: 'CRAFT', name: 'Fixture embroidery' }, actor),
    ).rejects.toThrow('audit store unavailable');
  });

  it('returns VILLAGE_NOT_FOUND before writing', async () => {
    const { repository, database, audit } = buildDeps();
    repository.findVillageById.mockResolvedValue(null);
    const service = new HeritageService(repository, database, audit);

    await expect(
      service.create({ villageId, category: 'FOOD', name: 'Fixture dish' }, actor),
    ).rejects.toMatchObject({ statusCode: 404, code: 'VILLAGE_NOT_FOUND' });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('lists with category filter and pagination', async () => {
    const { repository, database, audit } = buildDeps();
    repository.findPage.mockResolvedValue({ rows: [asRecord(heritagePlain)], count: 21 });
    const service = new HeritageService(repository, database, audit);

    const result = await service.listByVillage(villageId, { page: 2, limit: 20, category: 'CRAFT' });

    expect(repository.findVillageById).toHaveBeenCalledWith(villageId, {});
    expect(repository.findPage).toHaveBeenCalledWith(villageId, {
      offset: 20,
      limit: 20,
      category: 'CRAFT',
    });
    expect(result.items).toEqual([heritagePlain]);
    expect(result.pagination).toEqual({ page: 2, limit: 20, totalItems: 21, totalPages: 2 });
  });

  it('returns VILLAGE_NOT_FOUND when listing an unknown village', async () => {
    const { repository, database, audit } = buildDeps();
    repository.findVillageById.mockResolvedValue(null);
    const service = new HeritageService(repository, database, audit);

    await expect(service.listByVillage(villageId, { page: 1, limit: 20 })).rejects.toMatchObject({
      code: 'VILLAGE_NOT_FOUND',
    });
    expect(repository.findPage).not.toHaveBeenCalled();
  });
});

describe('LandmarkService', () => {
  const landmarkPlain = {
    id: 'landmark-1',
    villageId,
    type: 'SPRING',
    name: 'Fixture spring',
    description: null,
    historicalPeriod: null,
    latitude: '31.950000',
    longitude: '35.200000',
    sources: [],
    createdAt: now,
    updatedAt: now,
  };

  it('stores coordinates as separate columns and returns them as numbers', async () => {
    const { repository, database, audit, transaction } = buildDeps();
    repository.create.mockResolvedValue(asRecord(landmarkPlain));
    const service = new LandmarkService(repository, database, audit);

    const result = await service.create(
      {
        villageId,
        type: 'SPRING',
        name: 'Fixture spring',
        coordinates: { latitude: 31.95, longitude: 35.2 },
      },
      actor,
    );

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actor,
        action: 'CREATE',
        entityType: 'Landmark',
        entityId: 'landmark-1',
        after: expect.objectContaining({ coordinates: { latitude: 31.95, longitude: 35.2 } }),
      }),
      transaction,
    );

    expect(repository.create).toHaveBeenCalledWith(
      {
        villageId,
        type: 'SPRING',
        name: 'Fixture spring',
        description: null,
        historicalPeriod: null,
        latitude: 31.95,
        longitude: 35.2,
        sources: [],
      },
      { transaction },
    );
    expect(result.coordinates).toEqual({ latitude: 31.95, longitude: 35.2 });
    expect(result).not.toHaveProperty('latitude');
  });

  it('returns null coordinates when the location is unknown', async () => {
    const { repository, database, audit } = buildDeps();
    repository.create.mockResolvedValue(
      asRecord({ ...landmarkPlain, latitude: null, longitude: null }),
    );
    const service = new LandmarkService(repository, database, audit);

    const result = await service.create(
      { villageId, type: 'VIEWPOINT', name: 'Fixture viewpoint' },
      actor,
    );

    expect(repository.create.mock.calls[0][0]).toMatchObject({ latitude: null, longitude: null });
    expect(result.coordinates).toBeNull();
  });

  it('rejects duplicates per village and type', async () => {
    const { repository, database, audit } = buildDeps();
    repository.findDuplicate.mockResolvedValue({ id: 'landmark-existing' });
    const service = new LandmarkService(repository, database, audit);

    await expect(
      service.create({ villageId, type: 'SPRING', name: 'Fixture spring' }, actor),
    ).rejects.toMatchObject({ statusCode: 409, code: 'LANDMARK_ALREADY_EXISTS' });
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('propagates audit failures so the transaction rolls back', async () => {
    const { repository, database, audit } = buildDeps();
    repository.create.mockResolvedValue(asRecord(landmarkPlain));
    audit.record.mockRejectedValue(new Error('audit store unavailable'));
    const service = new LandmarkService(repository, database, audit);

    await expect(
      service.create({ villageId, type: 'SPRING', name: 'Fixture spring' }, actor),
    ).rejects.toThrow('audit store unavailable');
  });

  it('lists with type filter and pagination', async () => {
    const { repository, database, audit } = buildDeps();
    repository.findPage.mockResolvedValue({ rows: [], count: 0 });
    const service = new LandmarkService(repository, database, audit);

    const result = await service.listByVillage(villageId, { page: 1, limit: 20, type: 'SPRING' });

    expect(repository.findPage).toHaveBeenCalledWith(villageId, {
      offset: 0,
      limit: 20,
      type: 'SPRING',
    });
    expect(result).toEqual({
      landmarks: [],
      pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 },
    });
  });

  it('returns VILLAGE_NOT_FOUND for an unknown village', async () => {
    const { repository, database, audit } = buildDeps();
    repository.findVillageById.mockResolvedValue(null);
    const service = new LandmarkService(repository, database, audit);

    await expect(
      service.create({ villageId, type: 'SPRING', name: 'Fixture spring' }, actor),
    ).rejects.toMatchObject({ code: 'VILLAGE_NOT_FOUND' });
  });
});
