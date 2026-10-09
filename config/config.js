const dotenv = require('dotenv');

if (process.env.NODE_ENV === 'test') {
  dotenv.config({ path: '.env.test' });
}
dotenv.config();

const buildConfig = (databaseName) => ({
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: databaseName,
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  dialect: 'postgres',
  logging: process.env.DB_LOGGING === 'true' ? console.log : false,
  seederStorage: 'sequelize',
  seederStorageTableName: 'SequelizeData',
});

module.exports = {
  development: buildConfig(process.env.DB_NAME),
  test: buildConfig(process.env.DB_TEST_NAME || `${process.env.DB_NAME || 'qaryati'}_test`),
  production: {
    ...buildConfig(process.env.DB_NAME),
    dialectOptions:
      process.env.DB_SSL === 'true'
        ? { ssl: { require: true, rejectUnauthorized: false } }
        : undefined,
  },
};
