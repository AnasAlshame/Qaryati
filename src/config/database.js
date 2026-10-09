const { Sequelize } = require('sequelize');
const { env } = require('./env');

const sequelize = new Sequelize(
  env.database.name,
  env.database.user,
  env.database.password,
  {
    host: env.database.host,
    port: env.database.port,
    dialect: 'postgres',
    logging: env.database.logging ? console.log : false,
    dialectOptions: env.database.ssl
      ? { ssl: { require: true, rejectUnauthorized: false } }
      : {},
    pool: {
      max: env.database.poolMax,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  },
);

const connectDatabase = async () => {
  await sequelize.authenticate();
};

const disconnectDatabase = async () => {
  await sequelize.close();
};

module.exports = { sequelize, connectDatabase, disconnectDatabase };
