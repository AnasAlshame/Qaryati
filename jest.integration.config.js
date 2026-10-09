module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/integration'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup-integration.js'],
  clearMocks: true,
  testTimeout: 30000,
};

