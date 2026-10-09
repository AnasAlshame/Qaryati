const dotenv = require('dotenv');

dotenv.config({ path: '.env.test' });
dotenv.config();

if (process.env.NODE_ENV !== 'test') {
  throw new Error('Refusing to continue unless NODE_ENV=test.');
}

if (!process.env.DB_TEST_NAME) {
  throw new Error(
    'DB_TEST_NAME is required. Copy .env.test.example to .env.test and configure it.',
  );
}

if (process.env.DB_TEST_NAME === process.env.DB_NAME) {
  throw new Error('DB_TEST_NAME must not be the normal development DB_NAME.');
}

console.log(`Verified isolated test database: ${process.env.DB_TEST_NAME}`);

