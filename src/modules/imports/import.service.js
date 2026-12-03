const path = require('path');
const { Worker } = require('worker_threads');
const env = require('../../config/env');
const logger = require('../../config/logger');
const { ImportError } = require('./import.errors');
const { persistPolicyBatch } = require('./import.persistence');

const importWorkerPath = path.resolve(__dirname, '../../workers/import.worker.js');

function getFileType(originalName) {
  const extension = path.extname(originalName).toLowerCase();

  if (extension === '.csv') {
    return 'csv';
  }

  if (extension === '.xlsx' || extension === '.xls') {
    return 'excel';
  }

  throw new ImportError('Only .xlsx, .xls, and .csv files are supported', {
    statusCode: 400,
    code: 'INVALID_FILE_TYPE'
  });
}

function createReport(file, fileType) {
  return {
    fileName: file.originalname,
    fileType,
    fileSizeBytes: file.size,
    startedAt: new Date().toISOString(),
    completedAt: null,
    durationMs: null,
    totalRows: 0,
    successfulRecords: 0,
    failedRecords: 0,
    invalidRecords: 0,
    validationFailedRecords: 0,
    duplicateRecords: 0,
    databaseFailures: 0,
    insertedPolicies: 0,
    updatedPolicies: 0,
    failures: [],
    failuresTruncated: false
  };
}

function appendFailures(failures, report) {
  for (const failure of failures) {
    if (report.failures.length < env.importMaxReportedFailures) {
      report.failures.push(failure);
    } else {
      report.failuresTruncated = true;
    }
  }
}

function appendDatabaseResult(result, report) {
  report.successfulRecords += result.successCount;
  report.insertedPolicies += result.insertedPolicies;
  report.updatedPolicies += result.updatedPolicies;
  report.databaseFailures += result.failures.length;
  appendFailures(result.failures, report);
}

function buildBatchFailure(records, error) {
  logger.error('Policy import database batch failed', {
    error,
    rowNumbers: records.map((record) => record.rowNumber)
  });

  return records.map((record) => ({
    rowNumber: record.rowNumber,
    code: 'DATABASE_BATCH_FAILED',
    message: 'Row could not be imported because a database operation failed',
    details: [
      {
        field: 'database',
        message: 'Database batch operation failed',
        code: error.code || 'DATABASE_ERROR'
      }
    ]
  }));
}

async function handleBatch(message, report) {
  appendFailures(message.failures, report);

  try {
    const result = await persistPolicyBatch(message.records);
    appendDatabaseResult(result, report);
  } catch (error) {
    const failures = buildBatchFailure(message.records, error);
    report.databaseFailures += failures.length;
    appendFailures(failures, report);
  }
}

function importPolicies(file) {
  const fileType = getFileType(file.originalname);
  const report = createReport(file, fileType);
  const workerData = {
    filePath: file.path,
    fileType,
    batchSize: env.importBatchSize,
    maxRows: env.importMaxRows,
    maxReportedFailures: env.importMaxReportedFailures
  };

  return new Promise((resolve, reject) => {
    const worker = new Worker(importWorkerPath, { workerData });
    let settled = false;
    let processing = Promise.resolve();

    const timer = setTimeout(() => {
      fail(
        new ImportError('Import worker timed out', {
          statusCode: 504,
          code: 'IMPORT_TIMEOUT'
        })
      );
    }, env.importWorkerTimeoutMs);

    function clearTimer() {
      clearTimeout(timer);
    }

    function finish(summary) {
      if (settled) {
        return;
      }

      settled = true;
      clearTimer();

      report.completedAt = new Date().toISOString();
      report.durationMs = Date.now() - new Date(report.startedAt).getTime();
      report.totalRows = summary.totalRows;
      report.invalidRecords = summary.invalidRows;
      report.validationFailedRecords = summary.validationFailedRows || 0;
      report.duplicateRecords = summary.duplicateRows || 0;
      report.failedRecords = Math.max(summary.totalRows - report.successfulRecords, 0);
      report.failuresTruncated = report.failuresTruncated || summary.failuresTruncated;

      worker.terminate().catch(() => {});

      logger.info('Policy import completed', {
        fileName: report.fileName,
        totalRows: report.totalRows,
        successfulRecords: report.successfulRecords,
        failedRecords: report.failedRecords,
        insertedPolicies: report.insertedPolicies,
        updatedPolicies: report.updatedPolicies
      });

      resolve(report);
    }

    function fail(error) {
      if (settled) {
        return;
      }

      settled = true;
      clearTimer();
      worker.terminate().catch(() => {});

      logger.error('Policy import failed', {
        error,
        fileName: report.fileName
      });

      reject(error);
    }

    worker.on('message', (message) => {
      if (settled) {
        return;
      }

      if (message.type === 'batch') {
        processing = processing
          .then(() => handleBatch(message, report))
          .then(() => {
            worker.postMessage({
              type: 'ack',
              batchId: message.batchId
            });
          })
          .catch(fail);
        return;
      }

      if (message.type === 'complete') {
        processing = processing.then(() => finish(message.summary)).catch(fail);
        return;
      }

      if (message.type === 'fatal') {
        processing = processing
          .then(() => {
            throw new ImportError(message.error.message, {
              statusCode: 422,
              code: message.error.code,
              errors: message.error.details
            });
          })
          .catch(fail);
      }
    });

    worker.on('error', (error) => {
      fail(
        new ImportError('Import worker crashed', {
          statusCode: 500,
          code: 'IMPORT_WORKER_ERROR',
          errors: [{ message: error.message, code: 'WORKER_ERROR' }]
        })
      );
    });

    worker.on('exit', (code) => {
      if (!settled && code !== 0) {
        fail(
          new ImportError('Import worker stopped unexpectedly', {
            statusCode: 500,
            code: 'IMPORT_WORKER_EXITED',
            errors: [{ message: `Worker exited with code ${code}`, code: 'WORKER_EXIT' }]
          })
        );
      }
    });

    worker.postMessage({ type: 'start' });
  });
}

module.exports = {
  importPolicies
};
