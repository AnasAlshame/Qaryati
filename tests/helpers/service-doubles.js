/**
 * Test doubles for service unit tests: an in-memory transaction runner and an
 * audit recorder. They let a test check that a write and its audit entry share
 * one transaction without touching PostgreSQL. Atomicity against the real
 * database is covered by tests/integration/audit-coverage.integration.test.js.
 */
const TEST_ACTOR = Object.freeze({ id: 'a0000000-0000-4000-8000-0000000000aa', role: 'EDITOR' });

const createTransaction = () => ({ LOCK: { UPDATE: 'UPDATE', KEY_SHARE: 'KEY_SHARE' } });

/** Mimics `sequelize.transaction([options], callback)`. */
const createDatabase = (transaction = createTransaction()) => ({
  transaction: jest.fn((optionsOrCallback, maybeCallback) =>
    (typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback)(transaction),
  ),
});

const createAudit = () => ({ record: jest.fn().mockResolvedValue(undefined) });

module.exports = { TEST_ACTOR, createTransaction, createDatabase, createAudit };
