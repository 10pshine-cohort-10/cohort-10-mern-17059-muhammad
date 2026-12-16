import { app } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { serializeError } from './utils/serialize-error.js';

async function startServer(): Promise<void> {
  try {
    await connectDatabase();
    logger.info('Database connection established');
  } catch (error) {
    logger.fatal({ err: serializeError(error) }, 'Database connection failed');
    process.exitCode = 1;
    return;
  }

  const server = app.listen(env.PORT, env.HOST, () => {
    logger.info(
      {
        host: env.HOST,
        port: env.PORT,
        environment: env.NODE_ENV,
      },
      'API server listening',
    );
  });

  server.on('error', (error) => {
    logger.fatal({ err: serializeError(error) }, 'HTTP server failed');
    process.exitCode = 1;

    void disconnectDatabase().catch((disconnectError: unknown) => {
      logger.error(
        { err: serializeError(disconnectError) },
        'Failed to disconnect from database',
      );
    });
  });

  let isShuttingDown = false;

  function shutdown(signal: NodeJS.Signals): void {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;
    logger.info({ signal }, 'Shutting down API server');

    server.close((closeError) => {
      if (closeError) {
        logger.error({ err: serializeError(closeError) }, 'Failed to close HTTP server');
        process.exitCode = 1;
      }

      void (async () => {
        try {
          await disconnectDatabase();
          logger.info('Database connection closed');
        } catch (disconnectError) {
          logger.error(
            { err: serializeError(disconnectError) },
            'Failed to disconnect from database',
          );
          process.exitCode = 1;
        } finally {
          logger.info('API server stopped');
        }
      })();
    });
  }

  process.once('SIGINT', () => {
    shutdown('SIGINT');
  });

  process.once('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}

void startServer();
