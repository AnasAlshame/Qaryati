
const {
  AuthService,
} = require('../src/services/auth.service');

const userId = '11111111-1111-4111-8111-111111111111';
const viewerRoleId = '40000000-0000-4000-8000-000000000003';

const makeUser = (overrides = {}) => ({
  id: userId,
  email: 'user@example.com',
  passwordHash: 'stored-hash',
  roleId: viewerRoleId,
  role: { id: viewerRoleId, code: 'VIEWER' },
  isActive: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

const buildSubject = () => {
  const repository = {
    findByEmail: jest.fn().mockResolvedValue(null),
    findRoleByCode: jest.fn().mockResolvedValue({
      id: viewerRoleId,
      code: 'VIEWER',
    }),
    createUser: jest.fn(),
    findByEmailForAuthentication: jest.fn(),
    findById: jest.fn(),
  };

  repository.createUser.mockImplementation(
    async (values) => makeUser(values),
  );

  const hash = jest.fn().mockResolvedValue('secure-hash');
  const verify = jest.fn().mockResolvedValue(true);

  return {
    service: new AuthService(repository, hash, verify),
    repository,
    hash,
    verify,
  };
};

describe('AuthService', () => {
  it('registers a normalized email with VIEWER role', async () => {
    const { service, repository, hash } = buildSubject();

    const result = await service.register({
      email: ' User@Example.COM ',
      password: 'StrongPassword2026!',
    });

    expect(repository.findByEmail)
      .toHaveBeenCalledWith('user@example.com');

    expect(repository.findRoleByCode)
      .toHaveBeenCalledWith('VIEWER');

    expect(hash)
      .toHaveBeenCalledWith('StrongPassword2026!');

    expect(repository.createUser).toHaveBeenCalledWith({
      email: 'user@example.com',
      passwordHash: 'secure-hash',
      roleId: viewerRoleId,
    });

    expect(result.role).toBe('VIEWER');
    expect(result.passwordHash).toBeUndefined();
  });

  it('does not accept caller-controlled role escalation', async () => {
    const { service, repository } = buildSubject();

    const result = await service.register({
      email: 'user@example.com',
      password: 'StrongPassword2026!',
      roleId: 'admin-role',
      role: 'ADMIN',
    });

    expect(repository.findRoleByCode)
      .toHaveBeenCalledWith('VIEWER');

    expect(repository.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        roleId: viewerRoleId,
      }),
    );

    expect(result.role).toBe('VIEWER');
  });

  it('rejects duplicate email addresses', async () => {
    const { service, repository, hash } = buildSubject();

    repository.findByEmail.mockResolvedValue(makeUser());

    await expect(
      service.register({
        email: 'user@example.com',
        password: 'StrongPassword2026!',
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'EMAIL_ALREADY_REGISTERED',
    });

    expect(hash).not.toHaveBeenCalled();
    expect(repository.createUser).not.toHaveBeenCalled();
  });

  it('fails safely if the VIEWER role is missing', async () => {
    const { service, repository } = buildSubject();

    repository.findRoleByCode.mockResolvedValue(null);

    await expect(
      service.register({
        email: 'user@example.com',
        password: 'StrongPassword2026!',
      }),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: 'REGISTRATION_UNAVAILABLE',
    });

    expect(repository.createUser).not.toHaveBeenCalled();
  });

  it('authenticates valid credentials', async () => {
    const { service, repository, verify } = buildSubject();

    repository.findByEmailForAuthentication
      .mockResolvedValue(makeUser());

    const result = await service.authenticateCredentials({
      email: ' USER@EXAMPLE.COM ',
      password: 'StrongPassword2026!',
    });

    expect(repository.findByEmailForAuthentication)
      .toHaveBeenCalledWith('user@example.com');

    expect(verify).toHaveBeenCalledWith(
      'StrongPassword2026!',
      'stored-hash',
    );

    expect(result.id).toBe(userId);
    expect(result.role).toBe('VIEWER');
    expect(result.passwordHash).toBeUndefined();
  });

  it('rejects incorrect passwords', async () => {
    const { service, repository, verify } = buildSubject();

    repository.findByEmailForAuthentication
      .mockResolvedValue(makeUser());

    verify.mockResolvedValue(false);

    await expect(
      service.authenticateCredentials({
        email: 'user@example.com',
        password: 'WrongPassword',
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('rejects unknown accounts', async () => {
    const { service, repository } = buildSubject();

    repository.findByEmailForAuthentication
      .mockResolvedValue(null);

    await expect(
      service.authenticateCredentials({
        email: 'unknown@example.com',
        password: 'StrongPassword2026!',
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('rejects inactive accounts', async () => {
    const { service, repository } = buildSubject();

    repository.findByEmailForAuthentication
      .mockResolvedValue(makeUser({ isActive: false }));

    await expect(
      service.authenticateCredentials({
        email: 'user@example.com',
        password: 'StrongPassword2026!',
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('retrieves the authenticated user profile', async () => {
    const { service, repository } = buildSubject();

    repository.findById.mockResolvedValue(makeUser());

    const result = await service.getProfile(userId);

    expect(result.id).toBe(userId);
    expect(result.role).toBe('VIEWER');
    expect(result.passwordHash).toBeUndefined();
  });

  it('rejects a deleted user profile', async () => {
    const { service, repository } = buildSubject();

    repository.findById.mockResolvedValue(null);

    await expect(
      service.getProfile(userId),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  });
});
