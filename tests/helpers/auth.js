/**
 * Real-JWT helper for HTTP tests that mock services but not the database.
 *
 * Requests carry a genuine HS256 token signed with the test JWT_SECRET. The real
 * `requireAuthentication` and `requireRole` middleware verify it. Only the final
 * database lookup (`authService.getProfile`) is stubbed, and the stub mirrors
 * production: unknown and inactive users are rejected with 401.
 * Integration tests use real users instead (see tests/integration/helpers/auth-session.js).
 */
const { authService } = require('../../src/services/auth.service');
const { signAccessToken } = require('../../src/utils/access-token');
const { UnauthorizedError } = require('../../src/errors/app-error');

const TEST_USERS = Object.freeze({
  ADMIN: Object.freeze({
    id: 'a0000000-0000-4000-8000-000000000001',
    email: 'admin@example.test',
    role: 'ADMIN',
    isActive: true,
  }),
  EDITOR: Object.freeze({
    id: 'a0000000-0000-4000-8000-000000000002',
    email: 'editor@example.test',
    role: 'EDITOR',
    isActive: true,
  }),
  VIEWER: Object.freeze({
    id: 'a0000000-0000-4000-8000-000000000003',
    email: 'viewer@example.test',
    role: 'VIEWER',
    isActive: true,
  }),
  INACTIVE_EDITOR: Object.freeze({
    id: 'a0000000-0000-4000-8000-000000000004',
    email: 'inactive@example.test',
    role: 'EDITOR',
    isActive: false,
  }),
});

const installProfileStub = () => {
  jest.spyOn(authService, 'getProfile').mockImplementation(async (userId) => {
    const user = Object.values(TEST_USERS).find((candidate) => candidate.id === userId);
    if (!user || !user.isActive) throw new UnauthorizedError();
    return { ...user };
  });
};

/** `Authorization` header value for a fixture user (default EDITOR). */
const bearer = (userKey = 'EDITOR') => {
  const user = TEST_USERS[userKey];
  if (!user) throw new Error(`Unknown test user ${userKey}`);
  installProfileStub();
  return `Bearer ${signAccessToken(user.id, process.env.JWT_SECRET)}`;
};

/** The audit actor that controllers derive from the verified user. */
const actorOf = (userKey = 'EDITOR') => ({
  id: TEST_USERS[userKey].id,
  role: TEST_USERS[userKey].role,
});

module.exports = { TEST_USERS, bearer, actorOf };
