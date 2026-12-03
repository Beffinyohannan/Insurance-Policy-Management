const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Worker } = require('worker_threads');
const XLSX = require('xlsx');

const workerPath = path.resolve(__dirname, '../workers/import.worker.js');

function createTempDirectory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'insurance-import-'));
}

function runImportWorker(workerData) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerPath, { workerData });
    const batches = [];

    worker.on('message', (message) => {
      if (message.type === 'batch') {
        batches.push(message);
        worker.postMessage({ type: 'ack', batchId: message.batchId });
        return;
      }

      if (message.type === 'complete') {
        worker.terminate().catch(() => {});
        resolve({ batches, summary: message.summary });
        return;
      }

      if (message.type === 'fatal') {
        worker.terminate().catch(() => {});
        reject(message.error);
      }
    });

    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Worker exited with code ${code}`));
      }
    });

    worker.postMessage({ type: 'start' });
  });
}

test('CSV worker validates headers, transforms rows, and reports failures', async () => {
  const directory = createTempDirectory();
  const filePath = path.join(directory, 'policies.csv');

  fs.writeFileSync(
    filePath,
    [
      'policyNumber,policyStartDate,policyEndDate,email,firstName,category_name,company_name,agentName,accountName,phone',
      'POL-001,2026-01-01,2027-01-01,jane@example.com,Jane,Health,Acme,Agent A,Account A,555-0100',
      'POL-002,2026-02-01,2027-02-01,john@example.com,John,Auto,Acme,Agent A,Account A,555-0101',
      'POL-003,2026-03-01,2027-02-01,,,Health,Acme,Agent A,Account A,555-0102',
      'POL-001,2026-04-01,2027-04-01,duplicate@example.com,Duplicate,Health,Acme,Agent A,Account A,555-0103'
    ].join('\n')
  );

  try {
    const result = await runImportWorker({
      filePath,
      fileType: 'csv',
      batchSize: 2,
      maxRows: 100,
      maxReportedFailures: 100
    });

    assert.equal(result.summary.totalRows, 4);
    assert.equal(result.summary.validRows, 2);
    assert.equal(result.summary.invalidRows, 2);
    assert.equal(result.summary.validationFailedRows, 1);
    assert.equal(result.summary.duplicateRows, 1);
    assert.equal(result.batches.length, 2);

    const records = result.batches.flatMap((batch) => batch.records);
    const failures = result.batches.flatMap((batch) => batch.failures);

    assert.equal(records.length, 2);
    assert.equal(records[0].policyNumber, 'POL-001');
    assert.equal(records[0].user.email, 'jane@example.com');
    assert.equal(records[0].user.firstName, 'Jane');
    assert.equal(records[0].lob.sourceKey, 'lob:health');
    assert.equal(records[0].carrier.sourceKey, 'carrier:acme');
    assert.equal(records[1].rowNumber, 3);
    assert.equal(records[0].policyStartDate, '2026-01-01T00:00:00.000Z');

    assert.equal(failures.length, 2);
    assert.equal(failures[0].code, 'ROW_VALIDATION_FAILED');
    assert.equal(failures[1].code, 'DUPLICATE_POLICY_IN_FILE');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('XLSX worker parses workbook data inside the worker', async () => {
  const directory = createTempDirectory();
  const filePath = path.join(directory, 'policies.xlsx');
  const worksheet = XLSX.utils.aoa_to_sheet([
    [
      'policyNumber',
      'policyStartDate',
      'policyEndDate',
      'email',
      'firstName',
      'category_name',
      'company_name'
    ],
    ['POL-XLSX-1', '2026-06-01', '2027-06-01', 'xlsx@example.com', 'Excel', 'Life', 'Shield Co']
  ]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Policies');
  XLSX.writeFile(workbook, filePath);

  try {
    const result = await runImportWorker({
      filePath,
      fileType: 'excel',
      batchSize: 10,
      maxRows: 100,
      maxReportedFailures: 100
    });

    assert.equal(result.summary.totalRows, 1);
    assert.equal(result.summary.validRows, 1);
    assert.equal(result.summary.invalidRows, 0);
    assert.equal(result.batches[0].records[0].policyNumber, 'POL-XLSX-1');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('worker rejects a spreadsheet with missing required columns', async () => {
  const directory = createTempDirectory();
  const filePath = path.join(directory, 'invalid.csv');

  fs.writeFileSync(filePath, 'policyNumber\nPOL-001\n');

  try {
    await assert.rejects(
      runImportWorker({
        filePath,
        fileType: 'csv',
        batchSize: 10,
        maxRows: 100,
        maxReportedFailures: 100
      }),
      (error) => {
        assert.equal(error.code, 'INVALID_SPREADSHEET_COLUMNS');
        assert.equal(Array.isArray(error.details.missingColumns), true);
        return true;
      }
    );
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
