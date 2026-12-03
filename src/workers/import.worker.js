const fs = require('fs');
const { parentPort, workerData } = require('worker_threads');
const { parse } = require('csv-parse');
const XLSX = require('xlsx');
const {
  HEADER_LOOKUP,
  REQUIRED_HEADER_GROUPS,
  normalizeHeader
} = require('../modules/imports/import.constants');

const OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const {
  filePath,
  fileType,
  batchSize = 500,
  maxRows = 50000,
  maxReportedFailures = 1000
} = workerData;

let started = false;
let pendingAck = null;
let batchId = 0;
let pendingRowCount = 0;
let reportedFailureCount = 0;

const summary = {
  totalRows: 0,
  validRows: 0,
  invalidRows: 0,
  validationFailedRows: 0,
  duplicateRows: 0
};

const batchRecords = [];
const batchFailures = [];
const seenPolicyNumbers = new Set();

function fatalError(code, message, details) {
  const error = new Error(message);
  error.code = code;
  error.details = details;
  return error;
}

function normalizeText(value) {
  if (value === null || value === undefined) {
    return undefined;
  }

  if (value instanceof Date) {
    return value;
  }

  const text = String(value).trim().replace(/\s+/g, ' ');
  return text || undefined;
}

function normalizeSourceKey(value) {
  const text = normalizeText(value);

  if (!text || text instanceof Date) {
    return undefined;
  }

  return text.slice(0, 200);
}

function buildNameSourceKey(prefix, value) {
  const text = normalizeText(value);

  if (!text || text instanceof Date) {
    return undefined;
  }

  return `${prefix}:${text.toLowerCase()}`.slice(0, 200);
}

function normalizeEmail(value) {
  const text = normalizeText(value);

  if (!text || text instanceof Date) {
    return undefined;
  }

  return text.toLowerCase();
}

function normalizeObjectId(value) {
  const text = normalizeText(value);

  if (!text || text instanceof Date) {
    return undefined;
  }

  const candidate = String(text);

  if (!OBJECT_ID_PATTERN.test(candidate)) {
    return null;
  }

  return candidate;
}

function parseDate(value) {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);

    if (!parsed) {
      return undefined;
    }

    return new Date(
      Date.UTC(parsed.y, parsed.m - 1, parsed.d, parsed.H || 0, parsed.M || 0, parsed.S || 0)
    );
  }

  const text = String(value).trim();

  if (!text) {
    return undefined;
  }

  const isoDate = /^(\d{4})[-/](\d{2})[-/](\d{2})$/.exec(text);

  if (isoDate) {
    return new Date(Date.UTC(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3])));
  }

  const dayFirstDate = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(text);

  if (dayFirstDate) {
    return new Date(
      Date.UTC(Number(dayFirstDate[3]), Number(dayFirstDate[2]) - 1, Number(dayFirstDate[1]))
    );
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function compact(object) {
  return Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined)
  );
}

function addRowError(errors, field, message, code = 'INVALID_VALUE') {
  errors.push({ field, message, code });
}

function addFailure(failure) {
  summary.invalidRows += 1;

  if (failure.code === 'DUPLICATE_POLICY_IN_FILE') {
    summary.duplicateRows += 1;
  } else {
    summary.validationFailedRows += 1;
  }

  if (reportedFailureCount < maxReportedFailures) {
    batchFailures.push(failure);
    reportedFailureCount += 1;
  }
}

function validateHeaders(rawHeaders) {
  const headers = rawHeaders.map((header) => normalizeText(header) || '');
  const mappedFields = new Set();
  const fieldIndexes = new Map();

  headers.forEach((header, index) => {
    const canonicalField = HEADER_LOOKUP[normalizeHeader(header)];

    if (!canonicalField) {
      return;
    }

    mappedFields.add(canonicalField);

    if (!fieldIndexes.has(canonicalField)) {
      fieldIndexes.set(canonicalField, index);
    }
  });

  const missingColumns = REQUIRED_HEADER_GROUPS.filter((group) => {
    return !group.some((field) => mappedFields.has(field));
  }).map((group) => group.join(' or '));

  if (missingColumns.length > 0) {
    throw fatalError(
      'INVALID_SPREADSHEET_COLUMNS',
      'Spreadsheet is missing required columns',
      {
        missingColumns,
        foundColumns: headers.filter(Boolean)
      }
    );
  }

  return {
    headers,
    fieldIndexes
  };
}

function mapRow(record, fieldIndexes) {
  const row = {};

  for (const [field, index] of fieldIndexes.entries()) {
    row[field] = record[index];
  }

  return row;
}

function transformRow(row, rowNumber) {
  const errors = [];
  const policyNumber = normalizeText(row.policyNumber);

  if (!policyNumber || policyNumber instanceof Date) {
    addRowError(errors, 'policyNumber', 'policyNumber is required', 'REQUIRED');
  }

  const policyStartDate = parseDate(row.policyStartDate);

  if (!policyStartDate) {
    addRowError(errors, 'policyStartDate', 'policyStartDate must be a valid date', 'INVALID_DATE');
  }

  const policyEndDate = parseDate(row.policyEndDate);

  if (!policyEndDate) {
    addRowError(errors, 'policyEndDate', 'policyEndDate must be a valid date', 'INVALID_DATE');
  }

  if (policyStartDate && policyEndDate && policyEndDate < policyStartDate) {
    addRowError(
      errors,
      'policyEndDate',
      'policyEndDate must be on or after policyStartDate',
      'INVALID_DATE_ORDER'
    );
  }

  const userId = normalizeObjectId(row.userId);

  if (userId === null) {
    addRowError(errors, 'userId', 'userId must be a 24-character ObjectId', 'INVALID_OBJECT_ID');
  }

  const email = normalizeEmail(row.email);

  if (email && !EMAIL_PATTERN.test(email)) {
    addRowError(errors, 'email', 'email is invalid', 'INVALID_EMAIL');
  }

  const userSourceKey = normalizeSourceKey(row.userSourceKey);
  const firstName = normalizeText(row.firstName);

  if (!userId && !email && !userSourceKey) {
    addRowError(
      errors,
      'userId',
      'One of userId, email, or userSourceKey is required',
      'MISSING_USER_IDENTITY'
    );
  }

  if (!userId && !firstName) {
    addRowError(
      errors,
      'firstName',
      'firstName is required when a user is identified by email or sourceKey',
      'REQUIRED'
    );
  }

  const agentId = normalizeObjectId(row.agentId);

  if (agentId === null) {
    addRowError(errors, 'agentId', 'agentId must be a 24-character ObjectId', 'INVALID_OBJECT_ID');
  }

  const agentName = normalizeText(row.agentName);
  const agentSourceKey =
    normalizeSourceKey(row.agentSourceKey) || buildNameSourceKey('agent', agentName);

  if (!agentId && agentSourceKey && !agentName) {
    addRowError(
      errors,
      'agentName',
      'agentName is required when agentId is not provided',
      'REQUIRED'
    );
  }

  const userAccountId = normalizeObjectId(row.userAccountId);

  if (userAccountId === null) {
    addRowError(
      errors,
      'userAccountId',
      'userAccountId must be a 24-character ObjectId',
      'INVALID_OBJECT_ID'
    );
  }

  const accountName = normalizeText(row.accountName);
  const accountSourceKey =
    normalizeSourceKey(row.accountSourceKey) || buildNameSourceKey('account', accountName);

  if (!userAccountId && accountSourceKey && !accountName) {
    addRowError(
      errors,
      'accountName',
      'accountName is required when userAccountId is not provided',
      'REQUIRED'
    );
  }

  const policyCategoryId = normalizeObjectId(row.policyCategoryId);

  if (policyCategoryId === null) {
    addRowError(
      errors,
      'policyCategoryId',
      'policyCategoryId must be a 24-character ObjectId',
      'INVALID_OBJECT_ID'
    );
  }

  const categoryName = normalizeText(row.category_name);
  const categorySourceKey =
    normalizeSourceKey(row.categorySourceKey) || buildNameSourceKey('lob', categoryName);

  if (!policyCategoryId && !categoryName) {
    addRowError(
      errors,
      'category_name',
      'category_name is required when policyCategoryId is not provided',
      'REQUIRED'
    );
  }

  const companyId = normalizeObjectId(row.companyId);

  if (companyId === null) {
    addRowError(errors, 'companyId', 'companyId must be a 24-character ObjectId', 'INVALID_OBJECT_ID');
  }

  const companyName = normalizeText(row.company_name);
  const companySourceKey =
    normalizeSourceKey(row.companySourceKey) || buildNameSourceKey('carrier', companyName);

  if (!companyId && !companyName) {
    addRowError(
      errors,
      'company_name',
      'company_name is required when companyId is not provided',
      'REQUIRED'
    );
  }

  if (errors.length > 0) {
    addFailure({
      rowNumber,
      code: 'ROW_VALIDATION_FAILED',
      message: 'Row failed validation',
      details: errors
    });
    return null;
  }

  const normalizedPolicyNumber = String(policyNumber);

  if (seenPolicyNumbers.has(normalizedPolicyNumber)) {
    addFailure({
      rowNumber,
      code: 'DUPLICATE_POLICY_IN_FILE',
      message: `Duplicate policyNumber in file: ${normalizedPolicyNumber}`,
      details: [
        {
          field: 'policyNumber',
          message: 'Duplicate policyNumber in file',
          code: 'DUPLICATE_IN_FILE'
        }
      ]
    });
    return null;
  }

  seenPolicyNumbers.add(normalizedPolicyNumber);

  const user = compact({
    id: userId,
    email,
    sourceKey: userSourceKey,
    firstName,
    dob: parseDate(row.dob)?.toISOString(),
    address: normalizeText(row.address),
    phone: normalizeText(row.phone),
    state: normalizeText(row.state),
    zipCode: normalizeText(row.zipCode),
    gender: normalizeText(row.gender),
    userType: normalizeText(row.userType)
  });

  const agent = compact({
    id: agentId,
    sourceKey: agentSourceKey,
    agentName
  });

  const userAccount = compact({
    id: userAccountId,
    sourceKey: accountSourceKey,
    accountName
  });

  const lob = compact({
    id: policyCategoryId,
    sourceKey: categorySourceKey,
    category_name: categoryName
  });

  const carrier = compact({
    id: companyId,
    sourceKey: companySourceKey,
    company_name: companyName
  });

  return {
    rowNumber,
    policyNumber: normalizedPolicyNumber,
    policyStartDate: policyStartDate.toISOString(),
    policyEndDate: policyEndDate.toISOString(),
    user,
    agent,
    userAccount,
    lob,
    carrier
  };
}

async function sendBatch() {
  const records = batchRecords.splice(0, batchRecords.length);
  const failures = batchFailures.splice(0, batchFailures.length);
  pendingRowCount = 0;

  if (records.length === 0 && failures.length === 0) {
    return;
  }

  const currentBatchId = ++batchId;

  await new Promise((resolve) => {
    pendingAck = { batchId: currentBatchId, resolve };
    parentPort.postMessage({
      type: 'batch',
      batchId: currentBatchId,
      records,
      failures
    });
  });
}

async function processRecord(record, fieldIndexes) {
  summary.totalRows += 1;

  if (summary.totalRows > maxRows) {
    throw fatalError(
      'IMPORT_ROW_LIMIT_EXCEEDED',
      `Import exceeds the maximum of ${maxRows} rows`,
      { maxRows }
    );
  }

  const row = mapRow(record, fieldIndexes);
  const transformed = transformRow(row, summary.totalRows + 1);
  pendingRowCount += 1;

  if (transformed) {
    summary.validRows += 1;
    batchRecords.push(transformed);
  }

  if (pendingRowCount >= batchSize) {
    await sendBatch();
  }
}

async function processCsv() {
  const parser = fs.createReadStream(filePath).pipe(
    parse({
      bom: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: false
    })
  );

  let headerInfo;

  for await (const record of parser) {
    if (!headerInfo) {
      headerInfo = validateHeaders(record);
      continue;
    }

    await processRecord(record, headerInfo.fieldIndexes);
  }

  if (!headerInfo) {
    throw fatalError('EMPTY_FILE', 'Spreadsheet does not contain a header row');
  }
}

async function processExcel() {
  const workbook = XLSX.readFile(filePath, {
    cellDates: true,
    cellNF: false,
    cellText: false
  });
  const sheetName = workbook.SheetNames[0];

  if (!sheetName) {
    throw fatalError('EMPTY_WORKBOOK', 'Workbook does not contain any worksheets');
  }

  const worksheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: false
  });

  if (rows.length === 0) {
    throw fatalError('EMPTY_FILE', 'Spreadsheet does not contain a header row');
  }

  const headerInfo = validateHeaders(rows[0]);

  for (let index = 1; index < rows.length; index += 1) {
    await processRecord(rows[index], headerInfo.fieldIndexes);
  }
}

async function processFile() {
  if (!fs.existsSync(filePath)) {
    throw fatalError('FILE_NOT_FOUND', 'Uploaded file could not be found');
  }

  if (fileType === 'csv') {
    await processCsv();
  } else if (fileType === 'excel') {
    await processExcel();
  } else {
    throw fatalError('UNSUPPORTED_FILE_TYPE', 'Unsupported file type');
  }

  await sendBatch();

  parentPort.postMessage({
    type: 'complete',
    summary: {
      ...summary,
      failuresTruncated: summary.invalidRows > reportedFailureCount
    }
  });
}

parentPort.on('message', (message) => {
  if (message.type === 'ack' && pendingAck && pendingAck.batchId === message.batchId) {
    const { resolve } = pendingAck;
    pendingAck = null;
    resolve();
    return;
  }

  if (message.type === 'start' && !started) {
    started = true;

    processFile().catch((error) => {
      parentPort.postMessage({
        type: 'fatal',
        error: {
          code: error.code || 'IMPORT_WORKER_FAILED',
          message: error.message || 'Import worker failed',
          details: error.details
        }
      });
    });
  }
});
