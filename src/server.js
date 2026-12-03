const http = require('http');
const app = require('./app');
const env = require('./config/env');
const logger = require('./config/logger');
const { connectDatabase, disconnectDatabase } = require('./config/database');

let server;
let shuttingDown = false;

async function startServer() {
  try {
    await connectDatabase();

    server = http.createServer(app);

    server.listen(env.port, () => {
      logger.info('Insurance Policy Management API started', {
        port: env.port,
        environment: env.nodeEnv
      });
    });

    server.on('error', (error) => {
      logger.error('HTTP server error', { error });
      shutdown('SERVER_ERROR', 1);
    });
  } catch (error) {
    logger.error('Application failed to start', { error });
    process.exit(1);
  }
}

async function shutdown(signal, exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  logger.info('Shutdown initiated', { signal });

  const forceExitTimer = setTimeout(() => {
    logger.error('Forced shutdown after timeout', {
      timeoutMs: env.shutdownTimeoutMs
    });
    process.exit(1);
  }, env.shutdownTimeoutMs);

  forceExitTimer.unref();

  try {
    if (server && server.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });
      logger.info('HTTP server closed');
    }

    await disconnectDatabase();

    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  } catch (error) {
    logger.error('Error during shutdown', { error });
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

process.on('SIGINT', () => {
  shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { reason });
  shutdown('UNHANDLED_REJECTION', 1);
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', { error });
  shutdown('UNCAUGHT_EXCEPTION', 1);
});

startServer();
