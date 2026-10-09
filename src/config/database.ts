import { Sequelize } from 'sequelize';
import { env } from './env';

export const sequelize = new Sequelize(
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

export const connectDatabase = async (): Promise<void> => {
  await sequelize.authenticate();
};

export const disconnectDatabase = async (): Promise<void> => {
  await sequelize.close();
};
