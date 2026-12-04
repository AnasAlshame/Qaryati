const { AuditService, REDACTED, sanitizeForAudit } = require('../src/services/audit.service');

const actor = { id: 'fixture-editor-0001', role: 'EDITOR' };
const transaction = { id: 'fixture-transaction' };

const buildSubject = () => {
  const repository = { create: jest.fn().mockResolvedValue({}) };
  return { service: new AuditService(repository), repository };
};

describe('sanitizeForAudit', () => {
  it('redacts credential-like keys at any depth', () => {
    const result = sanitizeForAudit({
      name: 'Fixture user',
      password: 'never-store-me',
      passwordHash: 'hash',
      nested: { accessToken: 'abc', apiKey: 'xyz', keep: 1 },
      list: [{ refreshToken: 'r', title: 'ok' }],
    });

    expect(result).toEqual({
      name: 'Fixture user',
      password: REDACTED,
      passwordHash: REDACTED,
      nested: { accessToken: REDACTED, apiKey: REDACTED, keep: 1 },
      list: [{ refreshToken: REDACTED, title: 'ok' }],
    });
  });

  it('serializes dates and treats undefined as null', () => {
    expect(sanitizeForAudit(new Date('2026-01-02T00:00:00.000Z'))).toBe(
      '2026-01-02T00:00:00.000Z',
    );
    expect(sanitizeForAudit(undefined)).toBeNull();
  });
});

describe('AuditService.record', () => {
  it('writes actor, action, entity and sanitized state inside the given transaction', async () => {
    const { service, repository } = buildSubject();

    await service.record(
      {
        actor,
        action: 'CREATE',
        entityType: 'Landmark',
        entityId: 'landmark-1',
        villageId: '11111111-1111-4111-8111-111111111111',
        after: { name: 'Fixture spring', token: 'secret' },
      },
      transaction,
    );

    expect(repository.create).toHaveBeenCalledWith(
      {
        actorId: 'fixture-editor-0001',
        actorRole: 'EDITOR',
        action: 'CREATE',
        entityType: 'Landmark',
        entityId: 'landmark-1',
        villageId: '11111111-1111-4111-8111-111111111111',
        changes: { before: null, after: { name: 'Fixture spring', token: REDACTED } },
      },
      { transaction },
    );
  });

  it('stores only changed fields for updates', async () => {
    const { service, repository } = buildSubject();

    await service.record(
      {
        actor,
        action: 'UPDATE',
        entityType: 'PopulationRecord',
        entityId: 'p-1',
        before: { value: 100, year: 1945 },
        after: { value: 120, year: 1945 },
      },
      transaction,
    );

    expect(repository.create.mock.calls[0][0].changes).toEqual({
      before: { value: 100 },
      after: { value: 120 },
    });
  });

  it('refuses to write without a transaction or actor', async () => {
    const { service, repository } = buildSubject();
    const entry = { actor, action: 'CREATE', entityType: 'X', entityId: '1' };

    await expect(service.record(entry, undefined)).rejects.toMatchObject({
      code: 'AUDIT_FAILED',
    });
    await expect(service.record({ ...entry, actor: undefined }, transaction)).rejects.toMatchObject({
      code: 'AUDIT_FAILED',
    });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('propagates repository failures so the caller transaction rolls back', async () => {
    const { service, repository } = buildSubject();
    repository.create.mockRejectedValue(new Error('audit store unavailable'));

    await expect(
      service.record({ actor, action: 'CREATE', entityType: 'X', entityId: '1' }, transaction),
    ).rejects.toThrow('audit store unavailable');
  });
});
