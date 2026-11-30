const { UniqueConstraintError } = require('sequelize');
const { AuthService } = require('../src/services/auth.service');

const viewerRoleId =
  '40000000-0000-4000-8000-000000000003';

const credentials = {
  email: 'user@example.com',
  password: 'StrongPassword2026!',
};

const createSubject = (creationError) => {
  const repository = {
    findByEmail: jest.fn().mockResolvedValue(null),
    findRoleByCode: jest.fn().mockResolvedValue({
      id: viewerRoleId,
      code: 'VIEWER',
    }),
    createUser: jest.fn().mockRejectedValue(creationError),
  };

  const hash = jest.fn().mockResolvedValue('secure-hash');
  const verify = jest.fn();

  return {
    service: new AuthService(repository, hash, verify),
    repository,
  };
};

describe('Concurrent Registration Error Handling', () => {
  it('returns 409 for a database unique constraint conflict', async () => {
    const databaseError = new UniqueConstraintError({
      message: 'Duplicate email',
      errors: [],
      fields: { email: credentials.email },
    });

    const { service, repository } = createSubject(databaseError);

    await expect(
      service.register(credentials),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'EMAIL_ALREADY_REGISTERED',
    });

    expect(repository.createUser).toHaveBeenCalledTimes(1);
  });

  it('does not hide unrelated database errors', async () => {
    const databaseError = new Error('Database connection lost');

    const { service } = createSubject(databaseError);

    await expect(
      service.register(credentials),
    ).rejects.toBe(databaseError);
  });
});
