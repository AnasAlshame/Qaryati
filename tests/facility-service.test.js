const { createAudit, createDatabase } = require('./helpers/service-doubles');
﻿const {
  FacilityService,
} = require('../src/services/facility.service');

const villageId = '11111111-1111-4111-8111-111111111111';
const facilityId = '33333333-3333-4333-8333-333333333333';

const makeFacility = (overrides = {}) => ({
  id: facilityId,
  villageId,
  nameAr: 'مدرسة بيرزيت',
  nameEn: 'Birzeit School',
  category: 'EDUCATION',
  description: null,
  addressAr: null,
  contactPhone: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

const buildSubject = () => {
  const audit = createAudit();
  const repository = {
    findVillageById: jest.fn().mockResolvedValue({
      id: villageId,
    }),
    findPageByVillage: jest.fn().mockResolvedValue({
      rows: [makeFacility()],
      count: 12,
    }),
    findById: jest.fn().mockResolvedValue(makeFacility()),
    createFacility: jest.fn(),
    updateFacility: jest.fn(),
    deleteFacility: jest.fn().mockResolvedValue(1),
  };

  repository.createFacility.mockImplementation(
    async (values) => makeFacility(values),
  );

  repository.updateFacility.mockImplementation(
    async (facility, values) => ({
      ...facility,
      ...values,
    }),
  );

  return {
    service: new FacilityService(repository, audit, createDatabase()),
    audit,
    repository,
  };
};

describe('FacilityService', () => {
  it('lists facilities with pagination and category filtering', async () => {
    const { service, repository } = buildSubject();

    const result = await service.list({
      villageId,
      page: 2,
      limit: 5,
      category: 'EDUCATION',
    });

    expect(repository.findPageByVillage).toHaveBeenCalledWith(
      villageId,
      {
        offset: 5,
        limit: 5,
        category: 'EDUCATION',
      },
    );

    expect(result.facilities).toHaveLength(1);
    expect(result.pagination).toEqual({
      page: 2,
      limit: 5,
      totalItems: 12,
      totalPages: 3,
    });
  });

  it('rejects listing facilities for an unknown village', async () => {
    const { service, repository } = buildSubject();

    repository.findVillageById.mockResolvedValue(null);

    await expect(
      service.list({
        villageId,
        page: 1,
        limit: 20,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NOT_FOUND',
    });

    expect(repository.findPageByVillage).not.toHaveBeenCalled();
  });

  it('retrieves an existing facility', async () => {
    const { service, repository } = buildSubject();

    const result = await service.getById(facilityId);

    expect(result.id).toBe(facilityId);
    expect(result.category).toBe('EDUCATION');

    expect(repository.findById).toHaveBeenCalledWith(
      facilityId,
    );
  });

  it('rejects an unknown facility', async () => {
    const { service, repository } = buildSubject();

    repository.findById.mockResolvedValue(null);

    await expect(
      service.getById(facilityId),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'FACILITY_NOT_FOUND',
    });
  });

  it('creates a facility with nullable defaults', async () => {
    const { service, repository } = buildSubject();

    const result = await service.create({
      villageId,
      nameAr: 'مدرسة بيرزيت',
      category: 'EDUCATION',
    });

    expect(repository.createFacility).toHaveBeenCalledWith({
      villageId,
      nameAr: 'مدرسة بيرزيت',
      nameEn: null,
      category: 'EDUCATION',
      description: null,
      addressAr: null,
      contactPhone: null,
    }, expect.objectContaining({ transaction: expect.anything() }));

    expect(result.villageId).toBe(villageId);
  });

  it('prevents creation for an unknown village', async () => {
    const { service, repository } = buildSubject();

    repository.findVillageById.mockResolvedValue(null);

    await expect(
      service.create({
        villageId,
        nameAr: 'مركز صحي',
        category: 'HEALTHCARE',
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NOT_FOUND',
    });

    expect(repository.createFacility).not.toHaveBeenCalled();
  });

  it('partially updates a facility', async () => {
    const { service, repository } = buildSubject();

    const result = await service.update(facilityId, {
      category: 'COMMUNITY',
      description: 'Community facility',
    });

    expect(repository.updateFacility).toHaveBeenCalledWith(
      expect.objectContaining({
        id: facilityId,
      }),
      {
        category: 'COMMUNITY',
        description: 'Community facility',
      }, expect.objectContaining({ transaction: expect.anything() }),
    );

    expect(result.category).toBe('COMMUNITY');
    expect(result.description).toBe('Community facility');
  });

  it('deletes an existing facility', async () => {
    const { service, repository } = buildSubject();

    await service.delete(facilityId);

    expect(repository.deleteFacility).toHaveBeenCalledWith(
      expect.objectContaining({
        id: facilityId,
      }), expect.objectContaining({ transaction: expect.anything() }),
    );
  });

  it('does not delete a missing facility', async () => {
    const { service, repository } = buildSubject();

    repository.findById.mockResolvedValue(null);

    await expect(
      service.delete(facilityId),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'FACILITY_NOT_FOUND',
    });

    expect(repository.deleteFacility).not.toHaveBeenCalled();
  });
});
