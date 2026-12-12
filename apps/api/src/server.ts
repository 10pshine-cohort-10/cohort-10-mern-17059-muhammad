import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { serializeError } from './utils/serialize-error.js';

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
});

let isShuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info({ signal }, 'Shutting down API server');

  server.close((error) => {
    if (error) {
      logger.error({ err: serializeError(error) }, 'Failed to close HTTP server');
      process.exitCode = 1;
      return;
    }

    logger.info('API server stopped');
  });
}

process.once('SIGINT', () => {
  shutdown('SIGINT');
});

process.once('SIGTERM', () => {
  shutdown('SIGTERM');
});
