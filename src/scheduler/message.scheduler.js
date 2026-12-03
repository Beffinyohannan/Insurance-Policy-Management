process.env.SERVICE_NAME =
  process.env.SERVICE_NAME || 'insurance-policy-message-scheduler';

const env = require('../config/env');
const logger = require('../config/logger');
const {
  connectDatabase,
  disconnectDatabase
} = require('../config/database');
const { processDueSchedules, WORKER_ID } = require('./scheduler.service');

let intervalHandle;
let running = false;
let shuttingDown = false;

function delay(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

async function runSchedulerTick() {
  if (running || shuttingDown) {
    return;
  }

  running = true;

  try {
    const result = await processDueSchedules();

    if (result.recovered.failed > 0 || result.recovered.requeued > 0) {
      logger.warn('Recovered expired scheduler locks', result.recovered);
    }

    if (result.processed.length > 0) {
      const summary = result.processed.reduce(
        (counts, item) => {
          counts[item.status] = (counts[item.status] || 0) + 1;
          return counts;
        },
        {}
      );

      logger.info('Scheduler batch processed', {
        processed: result.processed.length,
        ...summary
      });
    }
  } catch (error) {
    logger.error('Scheduler tick failed', { error });
  } finally {
    running = false;
  }
}

async function startScheduler() {
  await connectDatabase();

  logger.info('Message scheduler started', {
    workerId: WORKER_ID,
    pollIntervalMs: env.schedulerPollIntervalMs,
    batchSize: env.schedulerBatchSize,
    lockTimeoutMs: env.schedulerLockTimeoutMs,
    retryBaseDelayMs: env.schedulerRetryBaseDelayMs,
    retryMaxDelayMs: env.schedulerRetryMaxDelayMs,
    environment: env.nodeEnv
  });

  await runSchedulerTick();

  intervalHandle = setInterval(runSchedulerTick, env.schedulerPollIntervalMs);
}

async function stopScheduler(signal, exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = undefined;
  }

  const waitUntil = Date.now() + env.shutdownTimeoutMs;

  while (running && Date.now() < waitUntil) {
    await delay(50);
  }

  try {
    await disconnectDatabase();
    logger.info('Message scheduler stopped', { signal });
  } catch (error) {
    logger.error('Error while stopping message scheduler', { error });
    process.exit(1);
    return;
  }

  process.exit(exitCode);
}

if (require.main === module) {
  startScheduler().catch((error) => {
    logger.error('Message scheduler failed to start', { error });
    process.exit(1);
  });

  process.on('SIGINT', () => stopScheduler('SIGINT'));
  process.on('SIGTERM', () => stopScheduler('SIGTERM'));

  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception in message scheduler', { error });
    stopScheduler('UNCAUGHT_EXCEPTION', 1);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection in message scheduler', { reason });
    stopScheduler('UNHANDLED_REJECTION', 1);
  });
}

module.exports = {
  runSchedulerTick,
  startScheduler,
  stopScheduler
};
