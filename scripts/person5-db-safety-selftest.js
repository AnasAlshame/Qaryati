"use strict";

// Safe offline checks; no database connection is created.
const assert = require('node:assert/strict');
const {
  assertPerson5TestEnvironment,
  verifyPerson5TestDatabase,
} = require('../tests/integration/helpers/person5-database-safety');

const name = 'qaryati_p5_it_1795610000000_deadbeef';
const token = 'a'.repeat(64);
const valid = {
  NODE_ENV: 'test',
  DB_TEST_NAME: name,
  DB_NAME: 'qaryati',
  DB_HOST: '127.0.0.1',
  PERSON5_TEST_DB_MARKER_TOKEN: token,
  PERSON5_TEST_DB_CONFIRM: `ALLOW_DESTRUCTIVE_PERSON5_TESTS:${name}`,
};

async function expectBlocked(description, task) {
  await assert.rejects(async () => task(), /PERSON5 DATABASE SAFETY BLOCK/);
  process.stdout.write(`PASS: blocked ${description}\n`);
}

async function main() {
  assert.equal(assertPerson5TestEnvironment(valid).testName, name);
  process.stdout.write('PASS: exact opt-in accepted for disposable database\n');

  for (const [description, change] of [
    ['development environment', { NODE_ENV: 'development' }],
    ['ordinary test database', { DB_TEST_NAME: 'qaryati_test' }],
    ['production database name', { DB_TEST_NAME: 'qaryati' }],
    ['same development and test database', { DB_NAME: name }],
    ['remote host', { DB_HOST: 'remote.example.org' }],
    ['missing explicit confirmation', { PERSON5_TEST_DB_CONFIRM: '' }],
    ['missing marker token', { PERSON5_TEST_DB_MARKER_TOKEN: '' }],
  ]) {
    await expectBlocked(description, () => assertPerson5TestEnvironment({ ...valid, ...change }));
  }

  function fakeDatabase(actualDatabase = name, marker = token) {
    let calls = 0;
    const client = {
      config: { database: name, host: valid.DB_HOST },
      async query(query) {
        calls++;
        if (query.startsWith('SELECT current_database()')) {
          return [[{ database_name: actualDatabase }], {}];
        }
        if (query.includes('qaryati_person5_test_guard')) {
          return [[{
            database_name: name,
            purpose: 'PERSON5_DISPOSABLE_INTEGRATION_TESTS_ONLY',
            marker_token: marker,
          }], {}];
        }
        throw new Error('Unexpected query');
      },
    };
    return { client, get calls() { return calls; } };
  }

  const safe = fakeDatabase();
  assert.equal(await verifyPerson5TestDatabase(safe.client, valid), true);
  assert.equal(safe.calls, 2);
  process.stdout.write('PASS: live database and marker both verified (mock only)\n');

  await expectBlocked('wrong connected database', async () => {
    await verifyPerson5TestDatabase(fakeDatabase('qaryati').client, valid);
  });
  await expectBlocked('wrong database marker', async () => {
    await verifyPerson5TestDatabase(fakeDatabase(name, 'b'.repeat(64)).client, valid);
  });
  await expectBlocked('missing marker table', async () => {
    await verifyPerson5TestDatabase({
      config: { database: name, host: valid.DB_HOST },
      async query(query) {
        if (query.startsWith('SELECT current_database()')) {
          return [[{ database_name: name }], {}];
        }
        throw new Error('relation does not exist');
      },
    }, valid);
  });
  await expectBlocked('mismatched configured Sequelize database', async () => {
    await verifyPerson5TestDatabase({
      config: { database: 'qaryati', host: valid.DB_HOST },
      async query() { throw new Error('SHOULD_NOT_BE_CALLED'); },
    }, valid);
  });

  process.stdout.write('PERSON5 DB SAFETY OFFLINE SELF-TEST: PASS\n');
}

main().catch((error) => {
  process.stderr.write(error.message + '\n');
  process.exitCode = 1;
});
