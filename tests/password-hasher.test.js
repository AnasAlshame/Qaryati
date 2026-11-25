
const {
  hashPassword,
  verifyPassword,
} = require('../src/utils/password-hasher');

describe('Password Hasher', () => {
  const password = 'Secure-Test-Password-2026!';

  it('produces a hash without exposing the password', async () => {
    const hash = await hashPassword(password);

    expect(hash).toMatch(/^scrypt\$/);
    expect(hash).not.toContain(password);
    expect(hash).not.toBe(password);
  });

  it('verifies a valid password', async () => {
    const hash = await hashPassword(password);

    await expect(
      verifyPassword(password, hash),
    ).resolves.toBe(true);
  });

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword(password);

    await expect(
      verifyPassword('Incorrect-Password', hash),
    ).resolves.toBe(false);
  });

  it('uses unique salts for identical passwords', async () => {
    const first = await hashPassword(password);
    const second = await hashPassword(password);

    expect(first).not.toBe(second);

    expect(await verifyPassword(password, first)).toBe(true);
    expect(await verifyPassword(password, second)).toBe(true);
  });

  it.each([
    '',
    'invalid',
    'sha256$invalid',
    'scrypt$32768$8$1$invalid$invalid',
    'scrypt$99999999$8$1$invalid$invalid',
  ])('rejects malformed stored hashes', async (hash) => {
    await expect(
      verifyPassword(password, hash),
    ).resolves.toBe(false);
  });

  it('rejects excessively large passwords', async () => {
    const oversized = 'A'.repeat(1025);

    await expect(
      hashPassword(oversized),
    ).rejects.toThrow('Invalid password input');
  });
});
