const {
  GeographySuggestionService,
} = require('../src/services/geography-suggestion.service');
const { NotFoundError } = require('../src/errors/app-error');
const {
  ExternalServiceTimeoutError,
} = require('../src/external/external-service-error');

const villageId = '11111111-1111-4111-8111-111111111111';

const village = {
  id: villageId,
  currentNameAr: 'arabic-name',
  currentNameEn: 'English Name',
  governorate: { nameAr: 'governorate-ar', nameEn: 'Nablus' },
};

const candidate = {
  latitude: 32.2,
  longitude: 35.3,
  displayName: 'Candidate',
  provider: 'nominatim',
  attribution: 'OpenStreetMap contributors, ODbL',
};

const buildSubject = () => {
  const villages = { getById: jest.fn() };
  const provider = { geocode: jest.fn() };
  return {
    service: new GeographySuggestionService(villages, provider),
    villages,
    provider,
  };
};

describe('GeographySuggestionService', () => {
  it('builds the query from the Arabic name and governorate and searches Palestine in Arabic', async () => {
    const { service, villages, provider } = buildSubject();
    villages.getById.mockResolvedValue(village);
    provider.geocode.mockResolvedValue([candidate]);

    const result = await service.suggest(villageId, { limit: 5 });

    expect(villages.getById).toHaveBeenCalledWith(villageId);
    expect(provider.geocode).toHaveBeenCalledWith({
      query: 'arabic-name, governorate-ar',
      countryCodes: ['ps'],
      language: 'ar',
      limit: 5,
    });
    expect(result).toEqual({
      villageId,
      query: 'arabic-name, governorate-ar',
      suggestions: [candidate],
    });
  });

  it('uses the q override and limit supplied by the editor', async () => {
    const { service, villages, provider } = buildSubject();
    villages.getById.mockResolvedValue(village);
    provider.geocode.mockResolvedValue([]);

    const result = await service.suggest(villageId, { q: 'Salim, Nablus', limit: 2 });

    expect(provider.geocode).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'Salim, Nablus', limit: 2 }),
    );
    expect(result.query).toBe('Salim, Nablus');
  });

  it('falls back to the English name when there is no Arabic name', async () => {
    const { service, villages, provider } = buildSubject();
    villages.getById.mockResolvedValue({
      ...village,
      currentNameAr: null,
      governorate: undefined,
    });
    provider.geocode.mockResolvedValue([]);

    await service.suggest(villageId, { limit: 5 });

    expect(provider.geocode).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'English Name' }),
    );
  });

  it('returns an empty list when the provider finds nothing', async () => {
    const { service, villages, provider } = buildSubject();
    villages.getById.mockResolvedValue(village);
    provider.geocode.mockResolvedValue([]);

    const result = await service.suggest(villageId, { limit: 5 });

    expect(result.suggestions).toEqual([]);
  });

  it('does not call the provider for an unknown village', async () => {
    const { service, villages, provider } = buildSubject();
    villages.getById.mockRejectedValue(
      new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND'),
    );

    await expect(service.suggest(villageId, { limit: 5 })).rejects.toMatchObject({
      statusCode: 404,
      code: 'VILLAGE_NOT_FOUND',
    });
    expect(provider.geocode).not.toHaveBeenCalled();
  });

  it('lets provider failures propagate unchanged for the error handler', async () => {
    const { service, villages, provider } = buildSubject();
    villages.getById.mockResolvedValue(village);
    provider.geocode.mockRejectedValue(new ExternalServiceTimeoutError());

    await expect(service.suggest(villageId, { limit: 5 })).rejects.toMatchObject({
      statusCode: 504,
      code: 'EXTERNAL_SERVICE_TIMEOUT',
    });
  });
});