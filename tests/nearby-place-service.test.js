const { createAudit, createDatabase } = require('./helpers/service-doubles');
const { NearbyPlaceService } = require('../src/services/nearby-place.service');

const villageId = '11111111-1111-4111-8111-111111111111';
const relatedId = '22222222-2222-4222-8222-222222222222';
const placeId = '33333333-3333-4333-8333-333333333333';

const village = { id: villageId };

// The service reads fields directly (update/delete) and serializes through get().
const placeRecord = (overrides = {}) => {
  const data = {
    id: placeId,
    villageId,
    relatedVillageId: null,
    name: 'Nablus',
    type: 'CITY',
    distanceKm: 5.5,
    source: 'MANUAL',
    ...overrides,
  };
  return { ...data, get: () => data };
};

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
    findVillageById: jest.fn(),
    findById: jest.fn(),
    findByVillageId: jest.fn(),
    findDuplicate: jest.fn(),
    createNearbyPlace: jest.fn(),
    updateNearbyPlace: jest.fn(),
    deleteNearbyPlace: jest.fn(),
  };

  return {
    service: new NearbyPlaceService(repository, database, audit),
    audit,
    repository,
    database,
    transaction,
  };
};

describe('NearbyPlaceService', () => {
  describe('getByVillageId', () => {
    it('throws VILLAGE_NOT_FOUND for an unknown village', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageById.mockResolvedValue(null);

      await expect(service.getByVillageId(villageId)).rejects.toMatchObject({
        statusCode: 404,
        code: 'VILLAGE_NOT_FOUND',
      });
      expect(repository.findByVillageId).not.toHaveBeenCalled();
    });

    it('returns the nearby places of the village', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageById.mockResolvedValue(village);
      repository.findByVillageId.mockResolvedValue([placeRecord()]);

      const result = await service.getByVillageId(villageId);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ name: 'Nablus', type: 'CITY' });
    });
  });

  describe('create', () => {
    it('creates a MANUAL place with a trimmed name after checking for duplicates', async () => {
      const { service, repository, transaction } = buildSubject();
      repository.findVillageById.mockResolvedValue(village);
      repository.findDuplicate.mockResolvedValue(null);
      repository.createNearbyPlace.mockResolvedValue(placeRecord());

      const result = await service.create(villageId, {
        name: '  Nablus  ',
        type: 'CITY',
        distanceKm: 5.5,
      });

      expect(repository.findDuplicate).toHaveBeenCalledWith(villageId, 'Nablus', 'CITY', {
        excludeId: undefined,
        transaction,
      });
      expect(repository.createNearbyPlace).toHaveBeenCalledWith(
        {
          villageId,
          relatedVillageId: null,
          name: 'Nablus',
          type: 'CITY',
          distanceKm: 5.5,
          source: 'MANUAL',
        },
        { transaction },
      );
      expect(result).toMatchObject({ name: 'Nablus', source: 'MANUAL' });
    });

    it('links a stored village when the place is of type VILLAGE', async () => {
      const { service, repository, transaction } = buildSubject();
      repository.findVillageById.mockResolvedValue(village);
      repository.findDuplicate.mockResolvedValue(null);
      repository.createNearbyPlace.mockResolvedValue(
        placeRecord({ type: 'VILLAGE', relatedVillageId: relatedId }),
      );

      await service.create(villageId, {
        name: 'Neighbour',
        type: 'VILLAGE',
        relatedVillageId: relatedId,
      });

      expect(repository.findVillageById).toHaveBeenCalledWith(relatedId, { transaction });
      expect(repository.createNearbyPlace).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'VILLAGE', relatedVillageId: relatedId }),
        { transaction },
      );
    });

    it('rejects an unknown village', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageById.mockResolvedValue(null);

      await expect(
        service.create(villageId, { name: 'Nablus', type: 'CITY' }),
      ).rejects.toMatchObject({ statusCode: 404, code: 'VILLAGE_NOT_FOUND' });
      expect(repository.createNearbyPlace).not.toHaveBeenCalled();
    });

    it('rejects a duplicate name and type for the same village', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageById.mockResolvedValue(village);
      repository.findDuplicate.mockResolvedValue(placeRecord());

      await expect(
        service.create(villageId, { name: 'Nablus', type: 'CITY' }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'NEARBY_PLACE_ALREADY_EXISTS',
      });
      expect(repository.createNearbyPlace).not.toHaveBeenCalled();
    });

    it('rejects a village related to itself with a 400 validation error', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageById.mockResolvedValue(village);

      await expect(
        service.create(villageId, {
          name: 'Self',
          type: 'VILLAGE',
          relatedVillageId: villageId,
        }),
      ).rejects.toMatchObject({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        details: [expect.objectContaining({ path: 'body.relatedVillageId' })],
      });
      expect(repository.createNearbyPlace).not.toHaveBeenCalled();
    });

    it('rejects relatedVillageId for a place that is not a VILLAGE', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageById.mockResolvedValue(village);

      await expect(
        service.create(villageId, {
          name: 'Nablus',
          type: 'CITY',
          relatedVillageId: relatedId,
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
      expect(repository.createNearbyPlace).not.toHaveBeenCalled();
    });

    it('rejects a related village that does not exist', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageById
        .mockResolvedValueOnce(village)
        .mockResolvedValueOnce(null);

      await expect(
        service.create(villageId, {
          name: 'Ghost',
          type: 'VILLAGE',
          relatedVillageId: relatedId,
        }),
      ).rejects.toMatchObject({
        statusCode: 404,
        code: 'RELATED_VILLAGE_NOT_FOUND',
      });
      expect(repository.createNearbyPlace).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates the changed fields, re-checks duplicates and marks the record MANUAL', async () => {
      const { service, repository, transaction } = buildSubject();
      const place = placeRecord();
      repository.findVillageById.mockResolvedValue(village);
      repository.findById.mockResolvedValue(place);
      repository.findDuplicate.mockResolvedValue(null);
      repository.updateNearbyPlace.mockResolvedValue(placeRecord({ name: 'Ramallah' }));

      const result = await service.update(villageId, placeId, { name: ' Ramallah ' });

      expect(repository.findDuplicate).toHaveBeenCalledWith(
        villageId,
        'Ramallah',
        'CITY',
        { excludeId: placeId, transaction },
      );
      expect(repository.updateNearbyPlace).toHaveBeenCalledWith(
        place,
        { name: 'Ramallah', source: 'MANUAL' },
        { transaction },
      );
      expect(result.name).toBe('Ramallah');
    });

    it('lets a type change clear the related village in the same request', async () => {
      const { service, repository, transaction } = buildSubject();
      const place = placeRecord({ type: 'VILLAGE', relatedVillageId: relatedId });
      repository.findVillageById.mockResolvedValue(village);
      repository.findById.mockResolvedValue(place);
      repository.findDuplicate.mockResolvedValue(null);
      repository.updateNearbyPlace.mockResolvedValue(placeRecord({ type: 'CITY' }));

      await service.update(villageId, placeId, { type: 'CITY', relatedVillageId: null });

      expect(repository.updateNearbyPlace).toHaveBeenCalledWith(
        place,
        { type: 'CITY', relatedVillageId: null, source: 'MANUAL' },
        { transaction },
      );
    });

    it('validates the final state: changing the type must not keep a related village', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageById.mockResolvedValue(village);
      repository.findById.mockResolvedValue(
        placeRecord({ type: 'VILLAGE', relatedVillageId: relatedId }),
      );

      await expect(
        service.update(villageId, placeId, { type: 'CITY' }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
      expect(repository.updateNearbyPlace).not.toHaveBeenCalled();
    });

    it('rejects a change that would duplicate another place', async () => {
      const { service, repository } = buildSubject();
      repository.findVillageById.mockResolvedValue(village);
      repository.findById.mockResolvedValue(placeRecord());
      repository.findDuplicate.mockResolvedValue({ id: 'other' });

      await expect(
        service.update(villageId, placeId, { name: 'Ramallah' }),
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'NEARBY_PLACE_ALREADY_EXISTS',
      });
      expect(repository.updateNearbyPlace).not.toHaveBeenCalled();
    });

    it.each([
      ['an unknown place', null],
      ['a place of another village', placeRecord({ villageId: relatedId })],
    ])('throws NEARBY_PLACE_NOT_FOUND for %s', async (_label, found) => {
      const { service, repository } = buildSubject();
      repository.findVillageById.mockResolvedValue(village);
      repository.findById.mockResolvedValue(found);

      await expect(
        service.update(villageId, placeId, { name: 'Ramallah' }),
      ).rejects.toMatchObject({
        statusCode: 404,
        code: 'NEARBY_PLACE_NOT_FOUND',
      });
      expect(repository.updateNearbyPlace).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('deletes an existing place and returns nothing', async () => {
      const { service, repository, transaction } = buildSubject();
      const place = placeRecord();
      repository.findById.mockResolvedValue(place);

      await expect(service.delete(villageId, placeId)).resolves.toBeUndefined();

      expect(repository.findById).toHaveBeenCalledWith(placeId, {
        transaction,
        lock: 'UPDATE',
      });
      expect(repository.deleteNearbyPlace).toHaveBeenCalledWith(place, { transaction });
    });

    it.each([
      ['an unknown place', null],
      ['a place of another village', placeRecord({ villageId: relatedId })],
    ])('throws NEARBY_PLACE_NOT_FOUND for %s', async (_label, found) => {
      const { service, repository } = buildSubject();
      repository.findById.mockResolvedValue(found);

      await expect(service.delete(villageId, placeId)).rejects.toMatchObject({
        statusCode: 404,
        code: 'NEARBY_PLACE_NOT_FOUND',
      });
      expect(repository.deleteNearbyPlace).not.toHaveBeenCalled();
    });
  });
});