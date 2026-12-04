/**
 * Real authentication for integration tests: users are stored in the isolated
 * PostgreSQL test database with a scrypt hash and a real role row. Tokens come
 * from the real signer, or from POST /auth/login when `viaLogin` is set. No
 * middleware is bypassed.
 */
const { randomUUID } = require('node:crypto');
const request = require('supertest');
const { app } = require('../../../src/app');
const { Role, User } = require('../../../src/models');
const { hashPassword } = require('../../../src/utils/password-hasher');
const { signAccessToken } = require('../../../src/utils/access-token');
const { getJwtSecret } = require('../../../src/config/jwt-secret');

const PASSWORD = 'Integration-Only-Passw0rd-2026!';
let passwordHashPromise;
const passwordHash = () => {
  passwordHashPromise ??= hashPassword(PASSWORD);
  return passwordHashPromise;
};

const ensureRole = async (code) => {
  const [role] = await Role.findOrCreate({
    where: { code },
    defaults: { code, description: `${code} (integration fixture)` },
  });
  return role;
};

/**
 * Creates a user with `roleCode` and returns its credentials and a bearer header.
 * Emails are unique so suites never collide on leftover rows.
 */
const createSession = async (roleCode = 'EDITOR', { isActive = true, viaLogin = false } = {}) => {
  const role = await ensureRole(roleCode);
  const email = `it-${roleCode.toLowerCase()}-${randomUUID()}@example.test`;
  const user = await User.create({
    email,
    passwordHash: await passwordHash(),
    roleId: role.id,
    isActive,
  });

  let token;
  if (viaLogin) {
    const response = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
    if (response.status !== 200) {
      throw new Error(`Fixture login failed with ${response.status}`);
    }
    token = response.body.data.accessToken;
  } else {
    token = signAccessToken(user.id, getJwtSecret());
  }

  return { user, email, password: PASSWORD, token, auth: `Bearer ${token}` };
};

/** Bearer header for a freshly created real EDITOR (for suites that truncate users per test). */
const editorAuth = async () => (await createSession('EDITOR')).auth;
/** Bearer header for a freshly created real ADMIN. */
const adminAuth = async () => (await createSession('ADMIN')).auth;

module.exports = { createSession, ensureRole, editorAuth, adminAuth, PASSWORD };
