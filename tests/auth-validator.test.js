
const {
  registerSchema,
  loginSchema,
} = require('../src/validators/auth.validator');

const parseRegistration = (body) =>
  registerSchema.safeParse({
    body,
    params: {},
    query: {},
  });

describe('Authentication Validation', () => {
  it('accepts and normalizes valid registration input', () => {
    const result = parseRegistration({
      email: ' USER@EXAMPLE.COM ',
      password: 'StrongPassword2026!',
    });

    expect(result.success).toBe(true);
    expect(result.data.body.email).toBe('user@example.com');
  });

  it('rejects invalid email addresses', () => {
    const result = parseRegistration({
      email: 'not-an-email',
      password: 'StrongPassword2026!',
    });

    expect(result.success).toBe(false);
  });

  it('rejects short passwords', () => {
    const result = parseRegistration({
      email: 'user@example.com',
      password: 'short',
    });

    expect(result.success).toBe(false);
  });

  it('rejects excessive password length', () => {
    const result = parseRegistration({
      email: 'user@example.com',
      password: 'A'.repeat(129),
    });

    expect(result.success).toBe(false);
  });

  it.each([
    { role: 'ADMIN' },
    { roleId: '40000000-0000-4000-8000-000000000001' },
    { isActive: true },
    { passwordHash: 'fake-hash' },
  ])('rejects unauthorized registration fields', (extra) => {
    const result = parseRegistration({
      email: 'user@example.com',
      password: 'StrongPassword2026!',
      ...extra,
    });

    expect(result.success).toBe(false);
  });

  it('accepts valid login input', () => {
    const result = loginSchema.safeParse({
      body: {
        email: 'USER@EXAMPLE.COM',
        password: 'StrongPassword2026!',
      },
      params: {},
      query: {},
    });

    expect(result.success).toBe(true);
    expect(result.data.body.email).toBe('user@example.com');
  });
});
