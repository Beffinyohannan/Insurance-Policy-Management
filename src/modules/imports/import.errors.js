class ImportError extends Error {
  constructor(message, { statusCode = 422, code = 'IMPORT_FAILED', errors, report } = {}) {
    super(message);
    this.name = 'ImportError';
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    this.report = report;
  }
}

module.exports = {
  ImportError
};
