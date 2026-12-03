process.env.SERVICE_NAME =
  process.env.SERVICE_NAME || 'insurance-policy-cpu-monitor';

const os = require('os');
const env = require('../config/env');
const logger = require('../config/logger');
const {
  calculateCpuUsage,
  getLoadAverage,
  takeCpuSnapshot
} = require('./cpu.usage');

let intervalHandle;
let previousSnapshot;
let highUsageSamples = 0;
let alertActive = false;
let shuttingDown = false;

function buildSampleMetadata(cpuUsagePercent) {
  return {
    cpuUsagePercent,
    thresholdPercent: env.cpuMonitorThresholdPercent,
    sustainedSamples: env.cpuMonitorSustainedSamples,
    cpuCount: os.cpus().length,
    loadAverage: getLoadAverage(),
    processId: process.pid,
    environment: env.nodeEnv
  };
}

function evaluateCpuUsage(cpuUsagePercent) {
  const metadata = buildSampleMetadata(cpuUsagePercent);
  logger.debug('CPU usage sample', metadata);

  if (cpuUsagePercent >= env.cpuMonitorThresholdPercent) {
    highUsageSamples += 1;

    if (!alertActive && highUsageSamples >= env.cpuMonitorSustainedSamples) {
      alertActive = true;
      logger.warn('High CPU usage detected', {
        ...metadata,
        consecutiveHighSamples: highUsageSamples
      });
    }

    return;
  }

  if (alertActive) {
    logger.info('CPU usage returned below threshold', metadata);
  }

  highUsageSamples = 0;
  alertActive = false;
}

function sampleCpuUsage() {
  const currentSnapshot = takeCpuSnapshot();
  const cpuUsagePercent = calculateCpuUsage(previousSnapshot, currentSnapshot);
  previousSnapshot = currentSnapshot;

  evaluateCpuUsage(cpuUsagePercent);
}

function startCpuMonitor() {
  if (intervalHandle) {
    return;
  }

  const cpuModel = os.cpus()[0]?.model || 'unknown';
  previousSnapshot = takeCpuSnapshot();

  logger.info('CPU monitor started', {
    intervalMs: env.cpuMonitorIntervalMs,
    thresholdPercent: env.cpuMonitorThresholdPercent,
    sustainedSamples: env.cpuMonitorSustainedSamples,
    cpuCount: os.cpus().length,
    cpuModel,
    processId: process.pid,
    environment: env.nodeEnv
  });

  intervalHandle = setInterval(() => {
    try {
      sampleCpuUsage();
    } catch (error) {
      logger.error('CPU monitor sample failed', { error });
    }
  }, env.cpuMonitorIntervalMs);
}

function stopCpuMonitor(signal, exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = undefined;
  }

  logger.info('CPU monitor stopped', {
    signal,
    processId: process.pid
  });

  process.exit(exitCode);
}

if (require.main === module) {
  startCpuMonitor();

  process.on('SIGINT', () => stopCpuMonitor('SIGINT'));
  process.on('SIGTERM', () => stopCpuMonitor('SIGTERM'));

  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception in CPU monitor', { error });
    stopCpuMonitor('UNCAUGHT_EXCEPTION', 1);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection in CPU monitor', { reason });
    stopCpuMonitor('UNHANDLED_REJECTION', 1);
  });
}

module.exports = {
  evaluateCpuUsage,
  sampleCpuUsage,
  startCpuMonitor,
  stopCpuMonitor
};
