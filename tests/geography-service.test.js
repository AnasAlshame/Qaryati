const { createAudit, createDatabase } = require('./helpers/service-doubles');
const { GeographyService } = require('../src/services/geography.service');

const villageId = '11111111-1111-4111-8111-111111111111';
const governorate = {
  id: '22222222-2222-4222-8222-222222222222',
  nameAr: 'governorate-ar',
  nameEn: 'Nablus',
};
const village = { id: villageId, governorate };

const geographyRecord = (overrides = {}) => ({
  get: () => ({
    id: '33333333-3333-4333-8333-333333333333',
    villageId,
    latitude: 32.22,
    longitude: 35.26,
    locationDescription: null,
    elevationMeters: null,
    areaKm2: null,
    coordinatesSource: 'MANUAL',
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
    findVillageWithGovernorate: jest.fn(),
    findByVillageId: jest.fn(),
    createGeography: jest.fn(),
    updateGeography: jest.fn(),
  };

  return {
    service: new GeographyService(repository, database, audit),
    audit,
    repository,
    database,
    transaction,
  };
};

describe('GeographyService', () => {
  describe('getByVillageId', () => {
    it('throws VILLAGE_NOT_FOUND for an unknown village', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageWithGovernorate.mockResolvedValue(null);

      await expect(service.getByVillageId(villageId)).rejects.toMatchObject({
        statusCode: 404,
        code: 'VILLAGE_NOT_FOUND',
      });
      expect(repository.findByVillageId).not.toHaveBeenCalled();
    });

    it('throws GEOGRAPHY_NOT_FOUND when the village has no geography yet', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageWithGovernorate.mockResolvedValue(village);
      repository.findByVillageId.mockResolvedValue(null);

      await expect(service.getByVillageId(villageId)).rejects.toMatchObject({
        statusCode: 404,
        code: 'GEOGRAPHY_NOT_FOUND',
      });
    });

    it('returns the geography with the governorate read from the village', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageWithGovernorate.mockResolvedValue(village);
      repository.findByVillageId.mockResolvedValue(geographyRecord());

      const result = await service.getByVillageId(villageId);

      expect(result).toMatchObject({
        villageId,
        latitude: 32.22,
        longitude: 35.26,
        coordinatesSource: 'MANUAL',
        governorate,
      });
    });
  });

  describe('upsert', () => {
    const input = { latitude: 32.22, longitude: 35.26, elevationMeters: 550 };

    it('creates the record when none exists and stores it as MANUAL', async () => {
      const { service, repository, transaction } = buildSubject();
      repository.findVillageWithGovernorate.mockResolvedValue(village);
      repository.findByVillageId.mockResolvedValue(null);
      repository.createGeography.mockResolvedValue(geographyRecord());

      const result = await service.upsert(villageId, input);

      expect(repository.findByVillageId).toHaveBeenCalledWith(villageId, {
        transaction,
        lock: 'UPDATE',
      });
      expect(repository.createGeography).toHaveBeenCalledWith(
        {
          villageId,
          latitude: 32.22,
          longitude: 35.26,
          locationDescription: null,
          elevationMeters: 550,
          areaKm2: null,
          coordinatesSource: 'MANUAL',
        },
        { transaction },
      );
      expect(repository.updateGeography).not.toHaveBeenCalled();
      expect(result.created).toBe(true);
    });

    it('replaces an existing record and resets omitted optional fields to null', async () => {
      const { service, repository, transaction } = buildSubject();
      const existing = geographyRecord({ coordinatesSource: 'GEOCODING_PROVIDER' });
      repository.findVillageWithGovernorate.mockResolvedValue(village);
      repository.findByVillageId.mockResolvedValue(existing);
      repository.updateGeography.mockResolvedValue(geographyRecord({ latitude: 31.9 }));

      const result = await service.upsert(villageId, { latitude: 31.9, longitude: 35.1 });

      expect(repository.updateGeography).toHaveBeenCalledWith(
        existing,
        {
          latitude: 31.9,
          longitude: 35.1,
          locationDescription: null,
          elevationMeters: null,
          areaKm2: null,
          coordinatesSource: 'MANUAL',
        },
        { transaction },
      );
      expect(repository.createGeography).not.toHaveBeenCalled();
      expect(result.created).toBe(false);
      expect(result.geography.latitude).toBe(31.9);
    });

    it('runs inside a single transaction', async () => {
      const { service, repository, database } = buildSubject();
      repository.findVillageWithGovernorate.mockResolvedValue(village);
      repository.findByVillageId.mockResolvedValue(null);
      repository.createGeography.mockResolvedValue(geographyRecord());

      await service.upsert(villageId, input);

      expect(database.transaction).toHaveBeenCalledTimes(1);
    });

    it('rejects an unknown village without writing anything', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageWithGovernorate.mockResolvedValue(null);

      await expect(service.upsert(villageId, input)).rejects.toMatchObject({
        statusCode: 404,
        code: 'VILLAGE_NOT_FOUND',
      });
      expect(repository.createGeography).not.toHaveBeenCalled();
      expect(repository.updateGeography).not.toHaveBeenCalled();
    });
  });
});
