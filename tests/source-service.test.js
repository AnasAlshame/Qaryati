const { SourceService } = require('../src/services/source.service');
const { createSourceSchema } = require('../src/validators/source.validator');
const { TEST_ACTOR, createAudit, createDatabase, createTransaction } = require('./helpers/service-doubles');

describe('SourceService', () => {
  const build = () => {
    const transaction = createTransaction();
    const repository = { create: jest.fn(async (values) => ({ id: 'source-1', ...values })) };
    const audit = createAudit();
    return { service: new SourceService(repository, audit, createDatabase(transaction)), repository, audit, transaction };
  };

  it('persists the citation and its audit entry in one transaction', async () => {
    const { service, repository, audit, transaction } = build();

    await expect(service.create({ title: 'Census', reference: '1922 census' }, TEST_ACTOR))
      .resolves.toEqual({ id: 'source-1', title: 'Census', reference: '1922 census', url: null });

    expect(repository.create).toHaveBeenCalledWith(
      { title: 'Census', reference: '1922 census', url: null },
      { transaction },
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ actor: TEST_ACTOR, action: 'CREATE', entityType: 'Source', entityId: 'source-1' }),
      transaction,
    );
  });

  it('propagates audit failures so the transaction rolls back', async () => {
    const { service, audit } = build();
    audit.record.mockRejectedValue(new Error('audit down'));

    await expect(service.create({ title: 'Census', reference: 'x' }, TEST_ACTOR)).rejects.toThrow('audit down');
  });
});

describe('createSourceSchema', () => {
  const parse = (body) => createSourceSchema.safeParse({ body, params: {}, query: {} });

  it('trims text', () => {
    expect(parse({ title: ' Census ', reference: ' 1922 census ' }).data.body)
      .toEqual({ title: 'Census', reference: '1922 census' });
  });

  it.each([
    { title: ' ', reference: 'Census' },
    { title: 'Census' },
    { title: 'Census', url: 'invalid' },
    { title: 'Census', reference: ' ' },
  ])('rejects invalid source input %#', (body) => {
    expect(parse(body).success).toBe(false);
  });
});
