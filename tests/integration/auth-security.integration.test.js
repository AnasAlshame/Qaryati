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
  hashPassword,
} = require('../../src/utils/password-hasher');

const email = 'security-regression@example.com';
const password = 'StrongSecurityPassword2026!';

let viewerRoleId;

const login = (loginEmail, loginPassword) =>
  request(app)
    .post('/api/v1/auth/login')
    .send({
      email: loginEmail,
      password: loginPassword,
    });

const createUser = async (overrides = {}) =>
  User.create({
    email,
    passwordHash: await hashPassword(password),
    roleId: viewerRoleId,
    ...overrides,
  });

describe('Real Authentication Security Regression', () => {
  beforeAll(async () => {
    assertPerson5TestEnvironment();

    initializeModels(sequelize);
    await connectDatabase();
    await verifyPerson5TestDatabase(sequelize);

    const [role] = await Role.findOrCreate({
      where: { code: 'VIEWER' },
      defaults: {
        id: '40000000-0000-4000-8000-000000000003',
        code: 'VIEWER',
        description: 'Read-only user',
      },
    });

    viewerRoleId = role.id;
  });

  beforeEach(async () => {
    await verifyPerson5TestDatabase(sequelize);

    await User.destroy({ where: { email } });
  });

  afterAll(async () => {
    await verifyPerson5TestDatabase(sequelize);

    await User.destroy({ where: { email } });
    await disconnectDatabase();
  });

  it('rejects unknown accounts without exposing their existence', async () => {
    const response = await login(email, password);

    expect(response.status).toBe(401);
    expect(response.body.error.code)
      .toBe('INVALID_CREDENTIALS');

    expect(response.body.data).toBeUndefined();
    expect(response.body.accessToken).toBeUndefined();
  });

  it('rejects incorrect passwords for existing accounts', async () => {
    await createUser();

    const response = await login(
      email,
      'IncorrectPassword2026!',
    );

    expect(response.status).toBe(401);
    expect(response.body.error.code)
      .toBe('INVALID_CREDENTIALS');

    expect(response.body.data).toBeUndefined();
  });

  it('rejects disabled accounts', async () => {
    await createUser({ isActive: false });

    const response = await login(email, password);

    expect(response.status).toBe(401);
    expect(response.body.error.code)
      .toBe('INVALID_CREDENTIALS');

    expect(response.body.data).toBeUndefined();
  });

  it('allows a valid account without leaking its password hash', async () => {
    const user = await createUser();

    const response = await login(email, password);

    expect(response.status).toBe(200);

    expect(response.body.data.accessToken)
      .toEqual(expect.any(String));

    expect(response.body.data.user).toMatchObject({
      id: user.id,
      email,
      role: 'VIEWER',
      isActive: true,
    });

    expect(response.body.data.user.passwordHash)
      .toBeUndefined();

    expect(JSON.stringify(response.body))
      .not.toContain(user.passwordHash);
  });
});
