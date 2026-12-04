const request = require('supertest');
const {
  assertPerson5TestEnvironment,
  verifyPerson5TestDatabase,
} = require('./helpers/person5-database-safety');
const { app } = require('../../src/app');

const {
  sequelize,
  connectDatabase,
  disconnectDatabase,
} = require('../../src/config/database');

const {
  initializeModels,
  Role,
  User,
} = require('../../src/models');

const {
  verifyPassword,
} = require('../../src/utils/password-hasher');

const viewerRoleId =
  '40000000-0000-4000-8000-000000000003';

const adminRoleId =
  '40000000-0000-4000-8000-000000000001';

const credentials = {
  email: 'integration@example.com',
  password: 'StrongPassword2026!',
};

const registerUser = async (body = credentials) => {
  return request(app)
    .post('/api/v1/auth/register')
    .send(body);
};

const loginUser = async (body = credentials) => {
  return request(app)
    .post('/api/v1/auth/login')
    .send(body);
};

describe('Authentication Integration', () => {
  beforeAll(async () => {
    assertPerson5TestEnvironment();

    initializeModels(sequelize);
    await connectDatabase();
    await verifyPerson5TestDatabase(sequelize);
  });

  beforeEach(async () => {
    await verifyPerson5TestDatabase(sequelize);

    await sequelize.query(
      'TRUNCATE TABLE "users", "roles" CASCADE',
    );

    await Role.bulkCreate([
      {
        id: adminRoleId,
        code: 'ADMIN',
        description: 'System administrator',
      },
      {
        id: '40000000-0000-4000-8000-000000000002',
        code: 'EDITOR',
        description: 'Content editor',
      },
      {
        id: viewerRoleId,
        code: 'VIEWER',
        description: 'Read-only user',
      },
    ]);
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('registers a VIEWER and securely stores the password', async () => {
    const response = await registerUser();

    expect(response.status).toBe(201);
    expect(response.body.data.role).toBe('VIEWER');

    const storedUser = await User
      .scope('withPasswordHash')
      .findOne({
        where: { email: credentials.email },
      });

    expect(storedUser).not.toBeNull();
    expect(storedUser.roleId).toBe(viewerRoleId);
    expect(storedUser.passwordHash)
      .not.toBe(credentials.password);

    expect(
      await verifyPassword(
        credentials.password,
        storedUser.passwordHash,
      ),
    ).toBe(true);

    expect(response.body.data.passwordHash)
      .toBeUndefined();
  });

  it('prevents role escalation during registration', async () => {
    const response = await registerUser({
      ...credentials,
      role: 'ADMIN',
      roleId: adminRoleId,
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code)
      .toBe('VALIDATION_ERROR');

    expect(await User.count()).toBe(0);
  });

  it('rejects duplicate emails regardless of case', async () => {
    const first = await registerUser();
    expect(first.status).toBe(201);

    const second = await registerUser({
      email: 'INTEGRATION@EXAMPLE.COM',
      password: 'AnotherPassword2026!',
    });

    expect(second.status).toBe(409);
    expect(second.body.error.code)
      .toBe('EMAIL_ALREADY_REGISTERED');

    expect(await User.count()).toBe(1);
  });

  it('logs in and retrieves the authenticated profile', async () => {
    const registration = await registerUser();
    expect(registration.status).toBe(201);

    const login = await loginUser();

    expect(login.status).toBe(200);
    expect(login.body.data.tokenType).toBe('Bearer');
    expect(login.body.data.expiresIn).toBe(900);

    const token = login.body.data.accessToken;

    const profile = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(profile.status).toBe(200);
    expect(profile.body.data).toMatchObject({
      id: registration.body.data.id,
      email: credentials.email,
      role: 'VIEWER',
      isActive: true,
    });

    expect(profile.body.data.passwordHash)
      .toBeUndefined();

    expect(login.body.data.user.passwordHash)
      .toBeUndefined();
  });

  it('rejects incorrect login credentials', async () => {
    await registerUser();

    const response = await loginUser({
      email: credentials.email,
      password: 'IncorrectPassword2026!',
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code)
      .toBe('INVALID_CREDENTIALS');
  });

  it('rejects inactive users and their existing tokens', async () => {
    const registration = await registerUser();
    expect(registration.status).toBe(201);

    const login = await loginUser();
    expect(login.status).toBe(200);

    const token = login.body.data.accessToken;

    await User.update(
      { isActive: false },
      { where: { id: registration.body.data.id } },
    );

    const blockedLogin = await loginUser();
    expect(blockedLogin.status).toBe(401);

    const blockedProfile = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(blockedProfile.status).toBe(401);
    expect(blockedProfile.body.error.code)
      .toBe('UNAUTHORIZED');
  });

  it('uses the current database role rather than a stale role', async () => {
    const registration = await registerUser();
    expect(registration.status).toBe(201);

    const login = await loginUser();
    expect(login.status).toBe(200);

    const token = login.body.data.accessToken;

    await User.update(
      { roleId: adminRoleId },
      { where: { id: registration.body.data.id } },
    );

    const profile = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(profile.status).toBe(200);
    expect(profile.body.data.role).toBe('ADMIN');
  });

  it('rejects requests without a valid access token', async () => {
    const missing = await request(app)
      .get('/api/v1/auth/me');

    const invalid = await request(app)
      .get('/api/v1/auth/me')
      .set(
        'Authorization',
        'Bearer invalid.token.signature',
      );

    expect(missing.status).toBe(401);
    expect(invalid.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHORIZED');
    expect(invalid.body.error.code).toBe('UNAUTHORIZED');
  });
});
