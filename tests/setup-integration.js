const dotenv = require('dotenv');

process.env.NODE_ENV = 'test';
dotenv.config({ path: '.env.test' });

if (!process.env.DB_TEST_NAME) {
  throw new Error(
    'Integration tests require DB_TEST_NAME in .env.test. Copy .env.test.example first.',
  );
}

if (process.env.DB_TEST_NAME === process.env.DB_NAME) {
  throw new Error('Refusing to run tests: DB_TEST_NAME must differ from DB_NAME.');
}

