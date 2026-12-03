const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createValidationError(message, field = 'username') {
  const error = new Error(message);
  error.statusCode = 400;
  error.code = 'VALIDATION_ERROR';
  error.errors = [
    {
      field,
      message,
      code: 'INVALID_VALUE'
    }
  ];
  return error;
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validatePolicySearchQuery(query = {}) {
  if (typeof query.username !== 'string' || !query.username.trim()) {
    throw createValidationError('username query parameter is required');
  }

  const email = normalizeEmail(query.username);

  if (!EMAIL_PATTERN.test(email)) {
    throw createValidationError('username must be a valid email address');
  }

  return email;
}

module.exports = {
  EMAIL_PATTERN,
  normalizeEmail,
  validatePolicySearchQuery
};
