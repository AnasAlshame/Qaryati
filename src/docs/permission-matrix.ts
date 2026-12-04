/**
 * The documented permission matrix: one entry per registered endpoint (relative to
 * /api/v1). It drives the OpenAPI security section and is enforced by
 * tests/route-access-policy.test.js and the real-JWT integration suite.
 * See docs/SECURITY_ACCESS_CONTROL.md for the reasoning behind each decision.
 */
export type AccessPolicy = 'PUBLIC' | 'AUTHENTICATED' | 'EDITOR' | 'ADMIN';

export const PERMISSION_MATRIX: Readonly<Record<string, AccessPolicy>> = Object.freeze({
  'GET /': 'PUBLIC',
  'GET /health': 'PUBLIC',
  'GET /openapi.json': 'PUBLIC',
  'POST /auth/register': 'PUBLIC',
  'POST /auth/login': 'PUBLIC',
  'GET /auth/me': 'AUTHENTICATED',

  'GET /users': 'ADMIN',
  'PATCH /users/:id': 'ADMIN',
  'GET /audit-logs': 'ADMIN',

  'GET /governorates': 'PUBLIC',
  'GET /local-authorities': 'PUBLIC',
  'POST /local-authorities': 'EDITOR',
  'GET /local-authorities/:id': 'PUBLIC',
  'PATCH /local-authorities/:id': 'EDITOR',
  'DELETE /local-authorities/:id': 'EDITOR',

  'GET /villages': 'PUBLIC',
  'POST /villages': 'EDITOR',
  'GET /villages/:id': 'PUBLIC',
  'PATCH /villages/:id': 'EDITOR',
  'DELETE /villages/:id': 'ADMIN',
  'GET /villages/:id/names': 'PUBLIC',
  'POST /villages/:id/names': 'EDITOR',
  'PATCH /villages/:id/names/:nameId': 'EDITOR',
  'DELETE /villages/:id/names/:nameId': 'EDITOR',

  'GET /geography/:villageId': 'PUBLIC',
  'PUT /geography/:villageId': 'EDITOR',
  'GET /geography/:villageId/suggestions': 'EDITOR',
  'GET /nearby-places/:villageId': 'PUBLIC',
  'POST /nearby-places/:villageId': 'EDITOR',
  'PATCH /nearby-places/:villageId/:placeId': 'EDITOR',
  'DELETE /nearby-places/:villageId/:placeId': 'EDITOR',

  'GET /sources': 'PUBLIC',
  'POST /sources': 'EDITOR',
  'POST /population': 'EDITOR',
  'GET /population/:villageId': 'PUBLIC',
  'PUT /population/:id': 'EDITOR',
  'DELETE /population/:id': 'EDITOR',

  'POST /history': 'EDITOR',
  'GET /history/:villageId': 'PUBLIC',
  'POST /heritage': 'EDITOR',
  'GET /heritage/:villageId': 'PUBLIC',
  'POST /landmarks': 'EDITOR',
  'GET /landmarks/:villageId': 'PUBLIC',

  'GET /villages/:villageId/agricultural-products': 'PUBLIC',
  'POST /villages/:villageId/agricultural-products': 'EDITOR',
  'GET /villages/:villageId/agricultural-products/:productId': 'PUBLIC',
  'PATCH /villages/:villageId/agricultural-products/:productId': 'EDITOR',
  'DELETE /villages/:villageId/agricultural-products/:productId': 'EDITOR',
  'GET /economy/:villageId': 'PUBLIC',
  'POST /economy/:villageId': 'EDITOR',
  'GET /economy/:villageId/:activityId': 'PUBLIC',
  'PATCH /economy/:villageId/:activityId': 'EDITOR',
  'DELETE /economy/:villageId/:activityId': 'EDITOR',
  'GET /facilities': 'PUBLIC',
  'POST /facilities': 'EDITOR',
  'GET /facilities/:facilityId': 'PUBLIC',
  'PATCH /facilities/:facilityId': 'EDITOR',
  'DELETE /facilities/:facilityId': 'EDITOR',
});
