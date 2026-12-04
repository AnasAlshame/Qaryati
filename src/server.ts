import type { Server } from 'node:http';
import { app } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { logger } from './utils/logger';

let server: Server | undefined;

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();
    server = app.listen(env.port, () => {
      logger.info(`Qaryati API listening on port ${env.port} (${env.nodeEnv})`, {
        port: env.port,
        environment: env.nodeEnv,
      });
    });
  } catch (error) {
    logger.error('Failed to start the application:', error as Error);
    process.exitCode = 1;
  }
};

const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  logger.info(`${signal} received. Shutting down gracefully.`);
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await disconnectDatabase();
};

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    shutdown(signal)
      .catch((error: unknown) => {
        logger.error('Graceful shutdown failed:', error as Error);
        process.exitCode = 1;
      })
      .finally(() => process.exit());
  });
}

void startServer();
