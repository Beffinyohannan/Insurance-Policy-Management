const mongoose = require('mongoose');
const logger = require('../config/logger');
const { sendError } = require('../utils/apiResponse');

function buildMongooseValidationErrors(error) {
  return Object.values(error.errors).map((fieldError) => ({
    field: fieldError.path,
    message: fieldError.message
  }));
}

function normalizeError(error) {
  if (error instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 400,
      message: 'Validation failed',
      code: 'VALIDATION_ERROR',
      errors: buildMongooseValidationErrors(error)
    };
  }

  if (error instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      message: 'Invalid value provided',
      code: 'CAST_ERROR',
      errors: [
        {
          field: error.path,
          message: `Invalid ${error.kind} value`
        }
      ]
    };
  }

  if (error && error.code === 11000) {
    return {
      statusCode: 409,
      message: 'Duplicate value detected',
      code: 'DUPLICATE_KEY',
      errors: [
        {
          field: Object.keys(error.keyValue || {}).join(', ') || 'unknown',
          message: 'Value already exists'
        }
      ]
    };
  }

  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return {
      statusCode: 400,
      message: 'Invalid JSON payload',
      code: 'INVALID_JSON'
    };
  }

  const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;

  return {
    statusCode,
    message: statusCode >= 500 ? 'Internal server error' : error.message,
    code: error.code || 'ERROR',
    errors: error.errors
  };
}

function errorHandler(error, req, res, next) {
  const normalized = normalizeError(error);

  if (normalized.statusCode >= 500) {
    logger.error('Request failed', {
      error,
      method: req.method,
      path: req.originalUrl,
      requestId: req.id
    });
  } else {
    logger.warn('Request rejected', {
      message: normalized.message,
      code: normalized.code,
      method: req.method,
      path: req.originalUrl,
      requestId: req.id
    });
  }

  return sendError(res, normalized);
}

module.exports = errorHandler;
