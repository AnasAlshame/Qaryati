"use strict";

// This helper is intentionally owned by Person 5's integration tests.
// It never creates/drops a database and never changes schema or data.
// Unsafe or unproven databases are rejected before any test writes.
const DATABASE_PATTERN = /^qaryati_p5_it_[0-9]{13}_[a-f0-9]{8}$/;
const MARKER_TABLE = 'public.qaryati_person5_test_guard';
const MARKER_PURPOSE = 'PERSON5_DISPOSABLE_INTEGRATION_TESTS_ONLY';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function fail() {
  // Deliberately do not print credentials or marker tokens.
  throw new Error(
    'PERSON5 DATABASE SAFETY BLOCK: use a newly provisioned, marked ' +
    'disposable local database. No integration test data was authorized for deletion.',
  );
}

function assertPerson5TestEnvironment(environment = process.env) {
  const testName = environment.DB_TEST_NAME;
  const developmentName = environment.DB_NAME;
  const host = environment.DB_HOST;
  const token = environment.PERSON5_TEST_DB_MARKER_TOKEN;
  const confirmation = environment.PERSON5_TEST_DB_CONFIRM;

  if (
    environment.NODE_ENV !== 'test' ||
    typeof testName !== 'string' ||
    !DATABASE_PATTERN.test(testName) ||
    typeof developmentName !== 'string' ||
    !developmentName.trim() ||
    testName === developmentName ||
    !LOOPBACK_HOSTS.has(host) ||
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/.test(token) ||
    confirmation !== `ALLOW_DESTRUCTIVE_PERSON5_TESTS:${testName}`
  ) {
    fail();
  }

  return { testName, host, token };
}

async function verifyPerson5TestDatabase(sequelize, environment = process.env) {
  const { testName, host, token } = assertPerson5TestEnvironment(environment);

  if (
    !sequelize ||
    !sequelize.config ||
    sequelize.config.database !== testName ||
    sequelize.config.host !== host ||
    typeof sequelize.query !== 'function'
  ) {
    fail();
  }

  let databaseRows;
  let markerRows;
  try {
    // Ask the actual PostgreSQL session rather than trusting .env alone.
    [databaseRows] = await sequelize.query(
      'SELECT current_database() AS database_name',
    );
    if (
      !Array.isArray(databaseRows) ||
      databaseRows.length !== 1 ||
      databaseRows[0].database_name !== testName
    ) {
      fail();
    }

    // Marker must exist already in the disposable database.
    // A missing table, wrong purpose or mismatched token fails closed.
    [markerRows] = await sequelize.query(
      `SELECT database_name, purpose, marker_token FROM ${MARKER_TABLE} ` +
        'WHERE database_name = current_database() LIMIT 2',
    );
  } catch (_error) {
    fail();
  }

  if (
    !Array.isArray(markerRows) ||
    markerRows.length !== 1 ||
    markerRows[0].database_name !== testName ||
    markerRows[0].purpose !== MARKER_PURPOSE ||
    markerRows[0].marker_token !== token
  ) {
    fail();
  }

  return true;
}

module.exports = {
  assertPerson5TestEnvironment,
  verifyPerson5TestDatabase,
};
