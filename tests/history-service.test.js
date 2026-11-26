const { HistoryService } = require('../src/services/history.service');

const villageId = '11111111-1111-4111-8111-111111111111';
const actor = { id: 'fixture-editor-0001', role: 'EDITOR' };
const now = new Date('2026-01-01T00:00:00.000Z');

const asRecord = (plain) => ({ ...plain, get: () => plain });

const overviewRecord = (revision, summary = `Fixture overview r${revision}`) =>
  asRecord({
    id: `overview-${revision}`,
    villageId,
    revision,
    summary,
    sources: [],
    createdAt: now,
    updatedAt: now,
  });

const eventRecord = (overrides = {}) =>
  asRecord({
    id: 'event-1',
    villageId,
    title: 'Fixture event',
    description: null,
    startYear: 1948,
    startMonth: null,
    startDay: null,
    endYear: null,
    endMonth: null,
    endDay: null,
    isApproximate: false,
    certainty: 'PROBABLE',
    sources: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });

const buildSubject = () => {
  const transaction = { LOCK: { KEY_SHARE: 'KEY_SHARE', UPDATE: 'UPDATE' } };
  const database = { transaction: jest.fn((callback) => callback(transaction)) };
  const repository = {
    findVillageById: jest.fn().mockResolvedValue({ id: villageId }),
    findCurrentOverview: jest.fn().mockResolvedValue(null),
    createOverview: jest.fn(),
    findDuplicateEvent: jest.fn().mockResolvedValue(null),
    createEvent: jest.fn(),
    findEventsPage: jest.fn(),
  };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  return {
    service: new HistoryService(repository, database, audit),
    repository,
    database,
    audit,
    transaction,
  };
};

const createEvent = (service, overrides = {}) =>
  service.create(
    { entryType: 'EVENT', villageId, title: 'Fixture event', startDate: { year: 1948 }, ...overrides },
    actor,
  );

describe('HistoryService overview revisions', () => {
  it('creates revision 1 and audits it in the same transaction', async () => {
    const { service, repository, database, audit, transaction } = buildSubject();
    repository.createOverview.mockResolvedValue(overviewRecord(1));

    const result = await service.create(
      { entryType: 'OVERVIEW', villageId, summary: 'Fixture overview r1' },
      actor,
    );

    expect(database.transaction).toHaveBeenCalledTimes(1);
    expect(repository.findVillageById).toHaveBeenCalledWith(villageId, {
      transaction,
      lock: 'KEY_SHARE',
    });
    expect(repository.createOverview).toHaveBeenCalledWith(
      { villageId, revision: 1, summary: 'Fixture overview r1', sources: [] },
      { transaction },
    );
    expect(result).toMatchObject({ entryType: 'OVERVIEW', revision: 1 });
    expect(audit.record).toHaveBeenCalledWith(
      {
        actor,
        action: 'CREATE',
        entityType: 'HistoricalOverview',
        entityId: 'overview-1',
        villageId,
        before: null,
        after: expect.objectContaining({ revision: 1, supersedesRevision: null }),
      },
      transaction,
    );
  });

  it('appends the next revision and records which revision it supersedes', async () => {
    const { service, repository, audit } = buildSubject();
    repository.findCurrentOverview.mockResolvedValue(overviewRecord(2));
    repository.createOverview.mockResolvedValue(overviewRecord(3));

    await service.create(
      { entryType: 'OVERVIEW', villageId, summary: 'Updated', baseRevision: 2 },
      actor,
    );

    expect(repository.createOverview.mock.calls[0][0].revision).toBe(3);
    expect(audit.record.mock.calls[0][0].after).toMatchObject({
      revision: 3,
      supersedesRevision: 2,
    });
  });

  it.each([
    ['a stale base revision', 1],
    ['a missing base revision', undefined],
  ])('rejects %s without writing or auditing', async (_label, baseRevision) => {
    const { service, repository, audit } = buildSubject();
    repository.findCurrentOverview.mockResolvedValue(overviewRecord(2));

    await expect(
      service.create({ entryType: 'OVERVIEW', villageId, summary: 'x', baseRevision }, actor),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'OVERVIEW_REVISION_CONFLICT',
      details: { currentRevision: 2, baseRevision: baseRevision ?? null },
    });
    expect(repository.createOverview).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('maps a concurrent unique-revision violation to a revision conflict', async () => {
    const { service, repository, audit } = buildSubject();
    const uniqueError = Object.assign(new Error('duplicate'), {
      name: 'SequelizeUniqueConstraintError',
    });
    repository.createOverview.mockRejectedValue(uniqueError);

    await expect(
      service.create({ entryType: 'OVERVIEW', villageId, summary: 'x' }, actor),
    ).rejects.toMatchObject({ code: 'OVERVIEW_REVISION_CONFLICT' });
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('propagates other database errors unchanged', async () => {
    const { service, repository } = buildSubject();
    repository.createOverview.mockRejectedValue(new Error('connection lost'));

    await expect(
      service.create({ entryType: 'OVERVIEW', villageId, summary: 'x' }, actor),
    ).rejects.toThrow('connection lost');
  });
});

describe('HistoryService events', () => {
  it('stores only the known date precision, applies defaults, and audits', async () => {
    const { service, repository, audit, transaction } = buildSubject();
    repository.createEvent.mockResolvedValue(
      eventRecord({ startYear: 1917, startMonth: 11, isApproximate: true }),
    );

    const result = await createEvent(service, {
      startDate: { year: 1917, month: 11 },
      isApproximate: true,
    });

    expect(repository.createEvent).toHaveBeenCalledWith(
      {
        villageId,
        title: 'Fixture event',
        description: null,
        startYear: 1917,
        startMonth: 11,
        startDay: null,
        endYear: null,
        endMonth: null,
        endDay: null,
        isApproximate: true,
        certainty: 'PROBABLE',
        sources: [],
      },
      { transaction },
    );
    expect(result).toMatchObject({
      entryType: 'EVENT',
      startDate: { year: 1917, month: 11, day: null },
      endDate: null,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actor,
        action: 'CREATE',
        entityType: 'HistoricalEvent',
        entityId: 'event-1',
        after: result,
      }),
      transaction,
    );
  });

  it('serializes an end date when present', async () => {
    const { service, repository } = buildSubject();
    repository.createEvent.mockResolvedValue(eventRecord({ endYear: 1949, endMonth: 3 }));

    const result = await createEvent(service, { endDate: { year: 1949, month: 3 } });

    expect(result.endDate).toEqual({ year: 1949, month: 3, day: null });
  });

  it('rejects an exact duplicate event without auditing', async () => {
    const { service, repository, audit } = buildSubject();
    repository.findDuplicateEvent.mockResolvedValue({ id: 'event-existing' });

    await expect(createEvent(service)).rejects.toMatchObject({
      statusCode: 409,
      code: 'HISTORICAL_EVENT_ALREADY_EXISTS',
      details: { existingEventId: 'event-existing' },
    });
    expect(repository.createEvent).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('returns VILLAGE_NOT_FOUND before writing', async () => {
    const { service, repository } = buildSubject();
    repository.findVillageById.mockResolvedValue(null);

    await expect(createEvent(service)).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NOT_FOUND',
    });
    expect(repository.createEvent).not.toHaveBeenCalled();
  });

  it('propagates audit failures so the transaction rolls back', async () => {
    const { service, repository, audit } = buildSubject();
    repository.createEvent.mockResolvedValue(eventRecord());
    audit.record.mockRejectedValue(new Error('audit store unavailable'));

    await expect(createEvent(service)).rejects.toThrow('audit store unavailable');
  });
});

describe('HistoryService.getByVillage', () => {
  it('returns the current overview and a paginated timeline without auditing reads', async () => {
    const { service, repository, audit } = buildSubject();
    repository.findCurrentOverview.mockResolvedValue(overviewRecord(2));
    repository.findEventsPage.mockResolvedValue({ rows: [eventRecord()], count: 51 });

    const result = await service.getByVillage(villageId, { page: 2, limit: 50 });

    expect(repository.findVillageById).toHaveBeenCalledWith(villageId, {});
    expect(repository.findEventsPage).toHaveBeenCalledWith(villageId, { offset: 50, limit: 50 });
    expect(result.history.overview.revision).toBe(2);
    expect(result.history.events).toHaveLength(1);
    expect(result.pagination).toEqual({ page: 2, limit: 50, totalItems: 51, totalPages: 2 });
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('returns null overview and empty events for a village without history', async () => {
    const { service, repository } = buildSubject();
    repository.findEventsPage.mockResolvedValue({ rows: [], count: 0 });

    const result = await service.getByVillage(villageId, { page: 1, limit: 50 });

    expect(result.history).toEqual({ villageId, overview: null, events: [] });
    expect(result.pagination.totalPages).toBe(0);
  });

  it('returns VILLAGE_NOT_FOUND for an unknown village', async () => {
    const { service, repository } = buildSubject();
    repository.findVillageById.mockResolvedValue(null);

    await expect(service.getByVillage(villageId, { page: 1, limit: 50 })).rejects.toMatchObject({
      code: 'VILLAGE_NOT_FOUND',
    });
    expect(repository.findEventsPage).not.toHaveBeenCalled();
  });
});
