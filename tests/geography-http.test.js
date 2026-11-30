const villageId = '11111111-1111-4111-8111-111111111111';

const mockGeography = {
  villageId,
  latitude: 32.22,
  longitude: 35.26,
  locationDescription: 'test location',
  elevationMeters: 550,
  areaKm2: null,
  coordinatesSource: 'MANUAL',
  governorate: {
    id: '22222222-2222-4222-8222-222222222222',
    nameAr: 'governorate-ar',
    nameEn: 'Nablus',
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const mockGeographyService = {
  getByVillageId: jest.fn(),
  upsert: jest.fn(),
};

const mockSuggestionService = {
  suggest: jest.fn(),
};

jest.mock('../src/services/geography.service', () => ({
  geographyService: mockGeographyService,
}));
jest.mock('../src/services/geography-suggestion.service', () => ({
  geographySuggestionService: mockSuggestionService,
}));

const request = require('supertest');
const { bearer, actorOf } = require('./helpers/auth');
const { app } = require('../src/app');
const { NotFoundError } = require('../src/errors/app-error');
const {
  ExternalServiceRateLimitedError,
  ExternalServiceTimeoutError,
} = require('../src/external/external-service-error');

describe('Geography HTTP API', () => {
  const validBody = {
    latitude: 32.22,
    longitude: 35.26,
    locationDescription: 'test location',
    elevationMeters: 550,
  };

  describe('PUT /api/v1/geography/:villageId', () => {
    it('creates a record and returns 201', async () => {
      mockGeographyService.upsert.mockResolvedValue({
        created: true,
        geography: mockGeography,
      });

      const response = await request(app)
        .put(`/api/v1/geography/${villageId}`)
        .set('Authorization', bearer())
        .send(validBody);

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ success: true, data: mockGeography });
      expect(mockGeographyService.upsert).toHaveBeenCalledWith(villageId, validBody, actorOf('EDITOR'));
    });

    it('replaces an existing record and returns 200', async () => {
      mockGeographyService.upsert.mockResolvedValue({
        created: false,
        geography: mockGeography,
      });

      const response = await request(app)
        .put(`/api/v1/geography/${villageId}`)
        .set('Authorization', bearer())
        .send(validBody);

      expect(response.status).toBe(200);
      expect(response.body.data.coordinatesSource).toBe('MANUAL');
    });

    it.each([
      ['latitude out of range', { latitude: 100, longitude: 35 }],
      ['longitude out of range', { latitude: 32, longitude: 181 }],
      ['missing longitude', { latitude: 32 }],
      ['non-positive area', { latitude: 32, longitude: 35, areaKm2: 0 }],
      ['elevation out of range', { latitude: 32, longitude: 35, elevationMeters: 5000 }],
      [
        'client-supplied provenance',
        { latitude: 32, longitude: 35, coordinatesSource: 'GEOCODING_PROVIDER' },
      ],
    ])('rejects %s', async (_label, body) => {
      const response = await request(app)
        .put(`/api/v1/geography/${villageId}`)
        .set('Authorization', bearer())
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(mockGeographyService.upsert).not.toHaveBeenCalled();
    });

    it('validates the village UUID', async () => {
      const response = await request(app)
        .put('/api/v1/geography/not-a-uuid')
        .set('Authorization', bearer())
        .send(validBody);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/v1/geography/:villageId', () => {
    it('returns the geography record', async () => {
      mockGeographyService.getByVillageId.mockResolvedValue(mockGeography);

      const response = await request(app).get(`/api/v1/geography/${villageId}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ success: true, data: mockGeography });
    });

    it('passes not-found errors through centralized handling', async () => {
      mockGeographyService.getByVillageId.mockRejectedValueOnce(
        new NotFoundError('Geography not found for this village', 'GEOGRAPHY_NOT_FOUND'),
      );

      const response = await request(app).get(`/api/v1/geography/${villageId}`);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'GEOGRAPHY_NOT_FOUND',
          message: 'Geography not found for this village',
        },
      });
    });
  });

  describe('GET /api/v1/geography/:villageId/suggestions', () => {
    const suggestionsPayload = {
      villageId,
      query: 'some query',
      suggestions: [],
    };

    it('uses the default limit when no query parameters are given', async () => {
      mockSuggestionService.suggest.mockResolvedValue(suggestionsPayload);

      const response = await request(app).get(
        `/api/v1/geography/${villageId}/suggestions`,
      ).set('Authorization', bearer());

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ success: true, data: suggestionsPayload });
      expect(mockSuggestionService.suggest).toHaveBeenCalledWith(villageId, { limit: 5 });
    });

    it('passes q and limit to the service', async () => {
      mockSuggestionService.suggest.mockResolvedValue(suggestionsPayload);

      const response = await request(app)
        .get(`/api/v1/geography/${villageId}/suggestions`)
        .set('Authorization', bearer())
        .query({ q: 'Salim, Nablus', limit: 3 });

      expect(response.status).toBe(200);
      expect(mockSuggestionService.suggest).toHaveBeenCalledWith(villageId, {
        q: 'Salim, Nablus',
        limit: 3,
      });
    });

    it.each([
      ['a limit above the maximum', { limit: 50 }],
      ['a too short q', { q: 'a' }],
      ['an unknown query parameter', { foo: 'bar' }],
    ])('rejects %s', async (_label, query) => {
      const response = await request(app)
        .get(`/api/v1/geography/${villageId}/suggestions`)
        .set('Authorization', bearer())
        .query(query);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(mockSuggestionService.suggest).not.toHaveBeenCalled();
    });

    it('maps a provider timeout to a standard 504 error', async () => {
      mockSuggestionService.suggest.mockRejectedValueOnce(
        new ExternalServiceTimeoutError(),
      );

      const response = await request(app).get(
        `/api/v1/geography/${villageId}/suggestions`,
      ).set('Authorization', bearer());

      expect(response.status).toBe(504);
      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'EXTERNAL_SERVICE_TIMEOUT',
          message: 'The external service did not respond in time',
        },
      });
    });

    it('maps a provider rate limit to a standard 503 error', async () => {
      mockSuggestionService.suggest.mockRejectedValueOnce(
        new ExternalServiceRateLimitedError(),
      );

      const response = await request(app).get(
        `/api/v1/geography/${villageId}/suggestions`,
      ).set('Authorization', bearer());

      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('EXTERNAL_SERVICE_RATE_LIMITED');
    });
  });
});
