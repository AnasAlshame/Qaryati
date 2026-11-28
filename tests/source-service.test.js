const { SourceService } = require('../src/services/source.service');

describe('SourceService', () => {
  const repository = { create: jest.fn(async (values) => values) };
  const service = new SourceService(repository);

  it('trims text and persists a textual reference', async () => {
    await expect(service.create({ title: ' Census ', reference: ' 1922 census ' }))
      .resolves.toEqual({ title: 'Census', reference: '1922 census', url: null });
  });

  it.each([
    { title: ' ', reference: 'Census' },
    { title: 'Census' },
    { title: 'Census', url: 'invalid' },
    { title: 'Census', reference: ' ' },
  ])('rejects invalid source input %#', async (input) => {
    await expect(service.create(input)).rejects.toMatchObject({ statusCode: 400 });
    expect(repository.create).not.toHaveBeenCalled();
  });
});
