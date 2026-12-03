const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const NODE_ENV_VALUES = ['development', 'test', 'production'];
const LOG_LEVEL_VALUES = ['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'];

function parseInteger(name, value, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }

  return parsed;
}

function validateEnv(rawEnv) {
  const nodeEnv = rawEnv.NODE_ENV || 'development';
  const logLevel = rawEnv.LOG_LEVEL || 'info';
  const mongoUri = rawEnv.MONGODB_URI;

  if (!NODE_ENV_VALUES.includes(nodeEnv)) {
    throw new Error(`NODE_ENV must be one of: ${NODE_ENV_VALUES.join(', ')}`);
  }

  if (!LOG_LEVEL_VALUES.includes(logLevel)) {
    throw new Error(`LOG_LEVEL must be one of: ${LOG_LEVEL_VALUES.join(', ')}`);
  }

  if (!mongoUri || !mongoUri.trim()) {
    throw new Error('MONGODB_URI is required');
  }

  return Object.freeze({
    nodeEnv,
    port: parseInteger('PORT', rawEnv.PORT || 3000, { min: 1, max: 65535 }),
    mongoUri: mongoUri.trim(),
    logLevel,
    logDir: rawEnv.LOG_DIR || 'logs',
    uploadDir: rawEnv.UPLOAD_DIR || 'uploads',
    importBatchSize: parseInteger('IMPORT_BATCH_SIZE', rawEnv.IMPORT_BATCH_SIZE || 500, {
      min: 1,
      max: 5000
    }),
    importMaxRows: parseInteger('IMPORT_MAX_ROWS', rawEnv.IMPORT_MAX_ROWS || 50000, {
      min: 1
    }),
    importMaxReportedFailures: parseInteger(
      'IMPORT_MAX_REPORTED_FAILURES',
      rawEnv.IMPORT_MAX_REPORTED_FAILURES || 1000,
      { min: 1 }
    ),
    importMaxFileSizeBytes: parseInteger(
      'IMPORT_MAX_FILE_SIZE_BYTES',
      rawEnv.IMPORT_MAX_FILE_SIZE_BYTES || 10485760,
      { min: 1024 }
    ),
    importWorkerTimeoutMs: parseInteger(
      'IMPORT_WORKER_TIMEOUT_MS',
      rawEnv.IMPORT_WORKER_TIMEOUT_MS || 300000,
      { min: 1000 }
    ),
    mongoServerSelectionTimeoutMs: parseInteger(
      'MONGO_SERVER_SELECTION_TIMEOUT_MS',
      rawEnv.MONGO_SERVER_SELECTION_TIMEOUT_MS || 10000,
      { min: 1000 }
    ),
    cpuMonitorIntervalMs: parseInteger(
      'CPU_MONITOR_INTERVAL_MS',
      rawEnv.CPU_MONITOR_INTERVAL_MS || 5000,
      { min: 1000, max: 3600000 }
    ),
    cpuMonitorThresholdPercent: parseInteger(
      'CPU_MONITOR_THRESHOLD_PERCENT',
      rawEnv.CPU_MONITOR_THRESHOLD_PERCENT || 80,
      { min: 1, max: 100 }
    ),
    cpuMonitorSustainedSamples: parseInteger(
      'CPU_MONITOR_SUSTAINED_SAMPLES',
      rawEnv.CPU_MONITOR_SUSTAINED_SAMPLES || 3,
      { min: 1, max: 60 }
    ),
    schedulerPollIntervalMs: parseInteger(
      'SCHEDULER_POLL_INTERVAL_MS',
      rawEnv.SCHEDULER_POLL_INTERVAL_MS || 5000,
      { min: 100, max: 3600000 }
    ),
    schedulerBatchSize: parseInteger(
      'SCHEDULER_BATCH_SIZE',
      rawEnv.SCHEDULER_BATCH_SIZE || 20,
      { min: 1, max: 1000 }
    ),
    schedulerLockTimeoutMs: parseInteger(
      'SCHEDULER_LOCK_TIMEOUT_MS',
      rawEnv.SCHEDULER_LOCK_TIMEOUT_MS || 60000,
      { min: 1000 }
    ),
    schedulerRetryBaseDelayMs: parseInteger(
      'SCHEDULER_RETRY_BASE_DELAY_MS',
      rawEnv.SCHEDULER_RETRY_BASE_DELAY_MS || 30000,
      { min: 100 }
    ),
    schedulerRetryMaxDelayMs: parseInteger(
      'SCHEDULER_RETRY_MAX_DELAY_MS',
      rawEnv.SCHEDULER_RETRY_MAX_DELAY_MS || 3600000,
      { min: 1000 }
    ),
    shutdownTimeoutMs: parseInteger(
      'SHUTDOWN_TIMEOUT_MS',
      rawEnv.SHUTDOWN_TIMEOUT_MS || 10000,
      { min: 1000 }
    )
  });
}

const env = validateEnv(process.env);

module.exports = Object.freeze({
  ...env,
  validateEnv
});
