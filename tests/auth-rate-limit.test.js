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

const userId =
  '11111111-1111-4111-8111-111111111111';

const credentials = {
  email: 'rate-limit@example.com',
  password: 'StrongPassword2026!',
};

const user = {
  id: userId,
  email: credentials.email,
  role: 'VIEWER',
  isActive: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

describe('Authentication Rate Limiting', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockAuthService.register.mockResolvedValue(user);

    mockAuthService.authenticateCredentials
      .mockResolvedValue(user);
  });

  it('does not exhaust the limit with successful logins', async () => {
    for (let i = 0; i < 12; i += 1) {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send(credentials);

      expect(response.status).toBe(200);
    }
  });

  it('blocks excessive failed login attempts', async () => {
    mockAuthService.authenticateCredentials
      .mockRejectedValue(
        new AppError(
          'Invalid email or password',
          401,
          'INVALID_CREDENTIALS',
        ),
      );

    for (let i = 0; i < 10; i += 1) {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send(credentials);

      expect(response.status).toBe(401);
    }

    const blocked = await request(app)
      .post('/api/v1/auth/login')
      .send(credentials);

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code)
      .toBe('RATE_LIMIT_EXCEEDED');

    expect(blocked.headers['retry-after'])
      .toBeDefined();

    expect(
      mockAuthService.authenticateCredentials,
    ).toHaveBeenCalledTimes(10);
  });

  it('blocks excessive registration requests', async () => {
    for (let i = 0; i < 10; i += 1) {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: `registration-${i}@example.com`,
          password: credentials.password,
        });

      expect(response.status).toBe(201);
    }

    const blocked = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'registration-blocked@example.com',
        password: credentials.password,
      });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code)
      .toBe('RATE_LIMIT_EXCEEDED');

    expect(blocked.headers['retry-after'])
      .toBeDefined();

    expect(mockAuthService.register)
      .toHaveBeenCalledTimes(10);
  });
});
