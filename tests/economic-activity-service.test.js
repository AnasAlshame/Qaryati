const { createAudit, createDatabase } = require('./helpers/service-doubles');
﻿const {
  EconomicActivityService,
} = require('../src/services/economic-activity.service');

const villageId = '11111111-1111-4111-8111-111111111111';
const activityId = '33333333-3333-4333-8333-333333333333';

const makeActivity = (overrides = {}) => ({
  id: activityId,
  villageId,
  nameAr: 'صناعة الصابون',
  nameEn: 'Soap Production',
  sector: 'INDUSTRY',
  description: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

const buildSubject = () => {
  const audit = createAudit();
  const repository = {
    findVillageById: jest.fn().mockResolvedValue({ id: villageId }),
    findPageByVillage: jest.fn().mockResolvedValue({
      rows: [makeActivity()],
      count: 11,
    }),
    findById: jest.fn().mockResolvedValue(makeActivity()),
    createActivity: jest.fn(),
    updateActivity: jest.fn(),
    deleteActivity: jest.fn().mockResolvedValue(1),
  };

  repository.createActivity.mockImplementation(
    async (values) => makeActivity(values),
  );

  repository.updateActivity.mockImplementation(
    async (activity, values) => ({
      ...activity,
      ...values,
    }),
  );

  return {
    service: new EconomicActivityService(repository, audit, createDatabase()),
    audit,
    repository,
  };
};

describe('EconomicActivityService', () => {
  it('lists activities with pagination and sector filtering', async () => {
    const { service, repository } = buildSubject();

    const result = await service.list(villageId, {
      page: 2,
      limit: 5,
      sector: 'INDUSTRY',
    });

    expect(repository.findPageByVillage).toHaveBeenCalledWith(
      villageId,
      {
        offset: 5,
        limit: 5,
        sector: 'INDUSTRY',
      },
    );

    expect(result.economicActivities).toHaveLength(1);

    expect(result.pagination).toEqual({
      page: 2,
      limit: 5,
      totalItems: 11,
      totalPages: 3,
    });
  });

  it('rejects listing an unknown village', async () => {
    const { service, repository } = buildSubject();

    repository.findVillageById.mockResolvedValue(null);

    await expect(
      service.list(villageId, { page: 1, limit: 20 }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NOT_FOUND',
    });

    expect(repository.findPageByVillage).not.toHaveBeenCalled();
  });

  it('retrieves an activity from its parent village', async () => {
    const { service, repository } = buildSubject();

    const result = await service.getById(villageId, activityId);

    expect(result.id).toBe(activityId);
    expect(result.sector).toBe('INDUSTRY');

    expect(repository.findById).toHaveBeenCalledWith(
      villageId,
      activityId,
    );
  });

  it('rejects an unknown activity', async () => {
    const { service, repository } = buildSubject();

    repository.findById.mockResolvedValue(null);

    await expect(
      service.getById(villageId, activityId),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'ECONOMIC_ACTIVITY_NOT_FOUND',
    });
  });

  it('creates an activity with nullable defaults', async () => {
    const { service, repository } = buildSubject();

    const result = await service.create(villageId, {
      nameAr: 'صناعة الصابون',
      sector: 'INDUSTRY',
    });

    expect(repository.createActivity).toHaveBeenCalledWith({
      villageId,
      nameAr: 'صناعة الصابون',
      nameEn: null,
      sector: 'INDUSTRY',
      description: null,
    }, expect.objectContaining({ transaction: expect.anything() }));

    expect(result.villageId).toBe(villageId);
  });

  it('rejects creating an activity in an unknown village', async () => {
    const { service, repository } = buildSubject();

    repository.findVillageById.mockResolvedValue(null);

    await expect(
      service.create(villageId, {
        nameAr: 'تجارة',
        sector: 'TRADE',
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NOT_FOUND',
    });

    expect(repository.createActivity).not.toHaveBeenCalled();
  });

  it('partially updates an activity', async () => {
    const { service, repository } = buildSubject();

    const result = await service.update(
      villageId,
      activityId,
      { sector: 'CRAFTS' },
    );

    expect(repository.updateActivity).toHaveBeenCalledWith(
      expect.objectContaining({ id: activityId }),
      { sector: 'CRAFTS' }, expect.objectContaining({ transaction: expect.anything() }),
    );

    expect(result.sector).toBe('CRAFTS');
  });

  it('deletes an activity belonging to the village', async () => {
    const { service, repository } = buildSubject();

    await service.delete(villageId, activityId);

    expect(repository.deleteActivity).toHaveBeenCalledWith(
      expect.objectContaining({ id: activityId }), expect.objectContaining({ transaction: expect.anything() }),
    );
  });

  it('does not delete an unknown activity', async () => {
    const { service, repository } = buildSubject();

    repository.findById.mockResolvedValue(null);

    await expect(
      service.delete(villageId, activityId),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'ECONOMIC_ACTIVITY_NOT_FOUND',
    });

    expect(repository.deleteActivity).not.toHaveBeenCalled();
  });
});
