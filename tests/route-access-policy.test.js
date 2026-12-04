/**
 * Route inventory guard. It walks every route registered on the real API router and
 * checks it against the documented permission matrix (docs/SECURITY_ACCESS_CONTROL.md).
 *
 * - Every registered endpoint must appear in the matrix, so a new route can't ship
 *   without a deliberate access decision.
 * - Protected routes must start with `requireAuthentication` and then the exact shared
 *   role guard, before validation or any controller, so authentication always runs
 *   before authorization and audit actor extraction.
 * - Public routes must not depend on authentication.
 */
const { apiRouter } = require('../src/routes');
const { healthRouter } = require('../src/routes/health.routes');
const { authRouter } = require('../src/routes/auth.routes');
const { economyRouter } = require('../src/routes/economy.routes');
const { facilityRouter } = require('../src/routes/facility.routes');
const { agriculturalProductRouter } = require('../src/routes/agricultural-product.routes');
const { villageRouter } = require('../src/routes/village.routes');
const { geographyRouter } = require('../src/routes/geography.routes');
const { nearbyPlaceRouter } = require('../src/routes/nearby-place.routes');
const { sourceRouter } = require('../src/routes/source.routes');
const { populationRouter } = require('../src/routes/population.routes');
const { historyRouter } = require('../src/routes/history.routes');
const { heritageRouter } = require('../src/routes/heritage.routes');
const { landmarkRouter } = require('../src/routes/landmark.routes');
const { governorateRouter, localAuthorityRouter } = require('../src/routes/local-authority.routes');
const { userRouter } = require('../src/routes/user.routes');
const { auditRouter } = require('../src/routes/audit.routes');
const { requireAuthentication } = require('../src/middleware/require-authentication');
const { requireAdmin, requireEditor } = require('../src/middleware/access-policy');

const MOUNTS = new Map([
  [healthRouter, '/health'],
  [authRouter, '/auth'],
  [economyRouter, '/economy'],
  [facilityRouter, '/facilities'],
  [agriculturalProductRouter, '/villages/:villageId/agricultural-products'],
  [villageRouter, '/villages'],
  [geographyRouter, '/geography'],
  [nearbyPlaceRouter, '/nearby-places'],
  [sourceRouter, '/sources'],
  [populationRouter, '/population'],
  [historyRouter, '/history'],
  [heritageRouter, '/heritage'],
  [landmarkRouter, '/landmarks'],
  [governorateRouter, '/governorates'],
  [localAuthorityRouter, '/local-authorities'],
  [userRouter, '/users'],
  [auditRouter, '/audit-logs'],
]);

const { PERMISSION_MATRIX } = require('./helpers/permission-matrix');

const collectEndpoints = () => {
  const endpoints = [];
  for (const layer of apiRouter.stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) {
        endpoints.push({
          key: `${method.toUpperCase()} ${layer.route.path}`,
          handles: layer.route.stack.filter((l) => l.method === method).map((l) => l.handle),
        });
      }
      continue;
    }
    const mount = MOUNTS.get(layer.handle);
    if (mount === undefined) {
      throw new Error('A router is mounted on apiRouter without an entry in MOUNTS');
    }
    for (const child of layer.handle.stack) {
      if (!child.route) continue;
      for (const method of Object.keys(child.route.methods)) {
        const subPath = child.route.path === '/' ? '' : child.route.path;
        endpoints.push({
          key: `${method.toUpperCase()} ${mount}${subPath}`,
          handles: child.route.stack.filter((l) => l.method === method).map((l) => l.handle),
        });
      }
    }
  }
  return endpoints;
};

const endpoints = collectEndpoints();

describe('Route access policy', () => {
  it('has a documented permission for every registered endpoint, and no stale entries', () => {
    const registered = endpoints.map(({ key }) => key).sort();
    expect(registered).toEqual(Object.keys(PERMISSION_MATRIX).sort());
  });

  it('protects every non-GET endpoint except login and registration', () => {
    const unprotectedWrites = endpoints
      .filter(({ key }) => !key.startsWith('GET '))
      .filter(({ handles }) => !handles.includes(requireAuthentication))
      .map(({ key }) => key);
    expect(unprotectedWrites).toEqual(['POST /auth/register', 'POST /auth/login']);
  });

  it.each(endpoints.map(({ key, handles }) => [key, PERMISSION_MATRIX[key], handles]))(
    '%s is %s',
    (key, policy, handles) => {
      switch (policy) {
        case 'PUBLIC':
          expect(handles).not.toContain(requireAuthentication);
          break;
        case 'AUTHENTICATED':
          expect(handles[0]).toBe(requireAuthentication);
          break;
        case 'EDITOR':
          expect(handles[0]).toBe(requireAuthentication);
          expect(handles[1]).toBe(requireEditor[1]);
          break;
        case 'ADMIN':
          expect(handles[0]).toBe(requireAuthentication);
          expect(handles[1]).toBe(requireAdmin[1]);
          break;
        default:
          throw new Error(`No policy documented for ${key}`);
      }
    },
  );
});

