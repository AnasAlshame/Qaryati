const mockAuthService = {
  register: jest.fn(),
  authenticateCredentials: jest.fn(),
  getProfile: jest.fn(),
};

jest.mock('../src/services/auth.service', () => ({
  authService: mockAuthService,
}));

const request = require('supertest');
const { app } = require('../src/app');
const { AppError } = require('../src/errors/app-error');
const {
  signAccessToken,
  verifyAccessToken,
} = require('../src/utils/access-token');

const userId = '11111111-1111-4111-8111-111111111111';
const secret = process.env.JWT_SECRET;

const user = {
  id: userId,
  email: 'user@example.com',
  role: 'VIEWER',
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const credentials = {
  email: 'user@example.com',
  password: 'StrongPassword2026!',
};

describe('Authentication HTTP API', () => {
  beforeEach(() => {
    mockAuthService.register.mockResolvedValue(user);
    mockAuthService.authenticateCredentials.mockResolvedValue(user);
    mockAuthService.getProfile.mockResolvedValue(user);
  });

  it('registers a user with HTTP 201', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send(credentials);

    expect(response.status).toBe(201);
    expect(response.body.data.role).toBe('VIEWER');
    expect(response.body.data.passwordHash).toBeUndefined();
    expect(mockAuthService.register)
      .toHaveBeenCalledWith(credentials);
  });

  it('rejects role escalation during registration', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        ...credentials,
        role: 'ADMIN',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(mockAuthService.register).not.toHaveBeenCalled();
  });

  it('returns a signed access token after login', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send(credentials);

    expect(response.status).toBe(200);
    expect(response.body.data.tokenType).toBe('Bearer');
    expect(response.body.data.expiresIn).toBe(900);
    expect(response.headers['cache-control']).toBe('no-store');

    const token = response.body.data.accessToken;

    expect(verifyAccessToken(token, secret)).toBe(userId);
    expect(response.body.data.user.passwordHash).toBeUndefined();
  });

  it('rejects invalid credentials', async () => {
    mockAuthService.authenticateCredentials.mockRejectedValueOnce(
      new AppError(
        'Invalid email or password',
        401,
        'INVALID_CREDENTIALS',
      ),
    );

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send(credentials);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects profile requests without a token', async () => {
    const response = await request(app)
      .get('/api/v1/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(mockAuthService.getProfile).not.toHaveBeenCalled();
  });

  it('rejects malformed access tokens', async () => {
    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.token.value');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(mockAuthService.getProfile).not.toHaveBeenCalled();
  });

  it('returns the current profile with a valid token', async () => {
    const token = signAccessToken(userId, secret);

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(user);
    expect(mockAuthService.getProfile)
      .toHaveBeenCalledWith(userId);
  });

  it('rejects a token belonging to an inactive user', async () => {
    mockAuthService.getProfile.mockRejectedValueOnce(
      new AppError(
        'Authentication required',
        401,
        'UNAUTHORIZED',
      ),
    );

    const token = signAccessToken(userId, secret);

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects invalid Authorization schemes', async () => {
    const token = signAccessToken(userId, secret);

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Basic ${token}`);

    expect(response.status).toBe(401);
    expect(mockAuthService.getProfile).not.toHaveBeenCalled();
  });
});
