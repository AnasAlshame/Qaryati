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

const email = 'registration-race-test@example.com';

const credentials = {
  email,
  password: 'StrongPassword2026!',
};

describe('Concurrent Registration Integration', () => {
  beforeAll(async () => {
    assertPerson5TestEnvironment();

    initializeModels(sequelize);
    await connectDatabase();
    await verifyPerson5TestDatabase(sequelize);

    await Role.findOrCreate({
      where: { code: 'VIEWER' },
      defaults: {
        id: '40000000-0000-4000-8000-000000000003',
        code: 'VIEWER',
        description: 'Read-only user',
      },
    });
  });

  beforeEach(async () => {
    await verifyPerson5TestDatabase(sequelize);

    await User.destroy({
      where: { email },
    });
  });

  afterAll(async () => {
    await verifyPerson5TestDatabase(sequelize);

    await User.destroy({
      where: { email },
    });

    await disconnectDatabase();
  });

  it('creates one account and rejects the duplicate with HTTP 409', async () => {
    const responses = await Promise.all([
      request(app)
        .post('/api/v1/auth/register')
        .send(credentials),

      request(app)
        .post('/api/v1/auth/register')
        .send(credentials),
    ]);

    const statuses = responses
      .map((response) => response.status)
      .sort((a, b) => a - b);

    expect(statuses).toEqual([201, 409]);

    const conflict = responses.find(
      (response) => response.status === 409,
    );

    expect(conflict.body.error.code)
      .toBe('EMAIL_ALREADY_REGISTERED');

    const count = await User.count({
      where: { email },
    });

    expect(count).toBe(1);
  });
});
