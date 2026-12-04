const villageId = '11111111-1111-4111-8111-111111111111';
const placeId = '33333333-3333-4333-8333-333333333333';

const mockPlace = {
  id: placeId,
  villageId,
  relatedVillageId: null,
  name: 'Nablus',
  type: 'CITY',
  distanceKm: 5.5,
  source: 'MANUAL',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const mockNearbyPlaceService = {
  getByVillageId: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

jest.mock('../src/services/nearby-place.service', () => ({
  nearbyPlaceService: mockNearbyPlaceService,
}));

const request = require('supertest');
const { bearer, actorOf } = require('./helpers/auth');
const { app } = require('../src/app');
const { ConflictError } = require('../src/errors/app-error');

describe('Nearby places HTTP API', () => {
  const base = `/api/v1/nearby-places/${villageId}`;

  describe('GET /api/v1/nearby-places/:villageId', () => {
    it('lists the nearby places of a village', async () => {
      mockNearbyPlaceService.getByVillageId.mockResolvedValue([mockPlace]);

      const response = await request(app).get(base);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ success: true, data: [mockPlace] });
      expect(mockNearbyPlaceService.getByVillageId).toHaveBeenCalledWith(villageId);
    });

    it('validates the village UUID', async () => {
      const response = await request(app).get('/api/v1/nearby-places/not-a-uuid');

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(mockNearbyPlaceService.getByVillageId).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/v1/nearby-places/:villageId', () => {
    const body = { name: 'Nablus', type: 'CITY', distanceKm: 5.5 };

    it('creates a place and returns 201', async () => {
      mockNearbyPlaceService.create.mockResolvedValue(mockPlace);

      const response = await request(app).post(base).set('Authorization', bearer()).send(body);

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ success: true, data: mockPlace });
      expect(mockNearbyPlaceService.create).toHaveBeenCalledWith(villageId, body, actorOf('EDITOR'));
    });

    it.each([
      ['an unknown type', { name: 'Nablus', type: 'MOUNTAIN' }],
      ['a missing type', { name: 'Nablus' }],
      ['an empty name', { name: '', type: 'CITY' }],
      ['a negative distance', { name: 'Nablus', type: 'CITY', distanceKm: -1 }],
      ['a malformed related village id', { name: 'X', type: 'VILLAGE', relatedVillageId: 'nope' }],
      ['client-supplied provenance', { name: 'Nablus', type: 'CITY', source: 'EXTERNAL_API' }],
    ])('rejects %s', async (_label, payload) => {
      const response = await request(app).post(base).set('Authorization', bearer()).send(payload);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(mockNearbyPlaceService.create).not.toHaveBeenCalled();
    });

    it('returns a duplicate as a standard 409 error', async () => {
      mockNearbyPlaceService.create.mockRejectedValueOnce(
        new ConflictError(
          'A nearby place with this name and type already exists for the village',
          'NEARBY_PLACE_ALREADY_EXISTS',
        ),
      );

      const response = await request(app).post(base).set('Authorization', bearer()).send(body);

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'NEARBY_PLACE_ALREADY_EXISTS',
          message: 'A nearby place with this name and type already exists for the village',
        },
      });
    });
  });

  describe('PATCH /api/v1/nearby-places/:villageId/:placeId', () => {
    it('partially updates a place', async () => {
      mockNearbyPlaceService.update.mockResolvedValue({ ...mockPlace, distanceKm: 6 });

      const response = await request(app)
        .patch(`${base}/${placeId}`)
        .set('Authorization', bearer())
        .send({ distanceKm: 6 });

      expect(response.status).toBe(200);
      expect(response.body.data.distanceKm).toBe(6);
      expect(mockNearbyPlaceService.update).toHaveBeenCalledWith(villageId, placeId, {
        distanceKm: 6,
      }, actorOf('EDITOR'));
    });

    it('rejects an empty PATCH body', async () => {
      const response = await request(app).patch(`${base}/${placeId}`).set('Authorization', bearer()).send({});

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(mockNearbyPlaceService.update).not.toHaveBeenCalled();
    });

    it('validates the place UUID', async () => {
      const response = await request(app)
        .patch(`${base}/not-a-uuid`)
        .set('Authorization', bearer())
        .send({ distanceKm: 6 });

      expect(response.status).toBe(400);
      expect(mockNearbyPlaceService.update).not.toHaveBeenCalled();
    });

    it('does not expose PUT for partial updates', async () => {
      const response = await request(app)
        .put(`${base}/${placeId}`)
        .set('Authorization', bearer())
        .send({ distanceKm: 6 });

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
    });
  });

  describe('DELETE /api/v1/nearby-places/:villageId/:placeId', () => {
    it('deletes a place and returns 204 without a body', async () => {
      mockNearbyPlaceService.delete.mockResolvedValue(undefined);

      const response = await request(app).delete(`${base}/${placeId}`).set('Authorization', bearer());

      expect(response.status).toBe(204);
      expect(response.body).toEqual({});
      expect(mockNearbyPlaceService.delete).toHaveBeenCalledWith(villageId, placeId, actorOf('EDITOR'));
    });

    it('validates the place UUID', async () => {
      const response = await request(app).delete(`${base}/not-a-uuid`).set('Authorization', bearer());

      expect(response.status).toBe(400);
      expect(mockNearbyPlaceService.delete).not.toHaveBeenCalled();
    });
  });
});