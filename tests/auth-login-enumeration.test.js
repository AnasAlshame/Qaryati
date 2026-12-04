const { AuthService } = require('../src/services/auth.service');

const credentials = {
  email: 'user@example.com',
  password: 'StrongPassword2026!',
};

const makeUser = (overrides = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  email: credentials.email,
  passwordHash: 'stored-password-hash',
  role: { code: 'VIEWER' },
  isActive: true,
  ...overrides,
});

const makeSubject = (user) => {
  const repository = {
    findByEmailForAuthentication: jest.fn()
      .mockResolvedValue(user),
  };

  const verify = jest.fn().mockResolvedValue(false);

  return {
    service: new AuthService(
      repository,
      jest.fn(),
      verify,
    ),
    repository,
    verify,
  };
};

describe('Login Account Enumeration Protection', () => {
  it('verifies a dummy hash for unknown accounts', async () => {
    const { service, verify } = makeSubject(null);

    await expect(
      service.authenticateCredentials(credentials),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });

    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify.mock.calls[0][0]).toBe(credentials.password);
    expect(verify.mock.calls[0][1]).toMatch(
      /^scrypt\$32768\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/,
    );
  });

  it('verifies a dummy hash for inactive accounts', async () => {
    const { service, verify } = makeSubject(
      makeUser({ isActive: false }),
    );

    await expect(
      service.authenticateCredentials(credentials),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });

    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify.mock.calls[0][1])
      .not.toBe('stored-password-hash');
  });

  it('uses the stored hash for active accounts', async () => {
    const { service, verify } = makeSubject(makeUser());

    await expect(
      service.authenticateCredentials(credentials),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });

    expect(verify).toHaveBeenCalledWith(
      credentials.password,
      'stored-password-hash',
    );
  });

  it('rejects accounts without a valid role', async () => {
    const { service, verify } = makeSubject(
      makeUser({ role: null }),
    );

    await expect(
      service.authenticateCredentials(credentials),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });

    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify.mock.calls[0][1])
      .not.toBe('stored-password-hash');
  });
});
