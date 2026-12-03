process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/insurance_policy_test';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEnv } = require('../config/env');
const { sendSuccess, sendError } = require('../utils/apiResponse');

function createResponseMock() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test('validateEnv applies safe defaults', () => {
  const config = validateEnv({
    NODE_ENV: 'development',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/insurance_policy_test'
  });

  assert.equal(config.port, 3000);
  assert.equal(config.logLevel, 'info');
  assert.equal(config.shutdownTimeoutMs, 10000);
});

test('validateEnv rejects a missing MongoDB URI', () => {
  assert.throws(
    () => validateEnv({ NODE_ENV: 'development' }),
    /MONGODB_URI is required/
  );
});

test('validateEnv rejects an invalid port', () => {
  assert.throws(
    () =>
      validateEnv({
        MONGODB_URI: 'mongodb://127.0.0.1:27017/insurance_policy_test',
        PORT: '70000'
      }),
    /PORT must be an integer/
  );
});

test('sendSuccess returns a consistent success response', () => {
  const res = createResponseMock();

  sendSuccess(res, { message: 'Healthy', data: { status: 'healthy' } });

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    success: true,
    message: 'Healthy',
    data: { status: 'healthy' }
  });
});

test('sendError returns a consistent error response', () => {
  const res = createResponseMock();

  sendError(res, {
    statusCode: 400,
    message: 'Validation failed',
    code: 'VALIDATION_ERROR',
    errors: [{ field: 'email', message: 'Invalid email' }]
  });

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, {
    success: false,
    message: 'Validation failed',
    code: 'VALIDATION_ERROR',
    errors: [{ field: 'email', message: 'Invalid email' }]
  });
});
