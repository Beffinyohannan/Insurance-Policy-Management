const {
  calculateScheduledAt,
  isValidTimeZone
} = require('../../utils/timezone');

const DEFAULT_TIMEZONE = 'Asia/Kolkata';
const DEFAULT_MAX_ATTEMPTS = 3;
const MAX_MESSAGE_LENGTH = 5000;

function createValidationError(errors) {
  const error = new Error('Validation failed');
  error.statusCode = 400;
  error.code = 'VALIDATION_ERROR';
  error.errors = errors;
  return error;
}

function isValidDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return false;
  }

  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, dayOfMonth));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === dayOfMonth
  );
}

function isValidTime(time) {
  if (typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) {
    return false;
  }

  const [hour, minute] = time.split(':').map(Number);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

function validateScheduleMessageInput(input = {}) {
  const errors = [];
  const message = typeof input.message === 'string' ? input.message.trim() : '';
  const day = typeof input.day === 'string' ? input.day.trim() : '';
  const time = typeof input.time === 'string' ? input.time.trim() : '';
  const timezone =
    typeof input.timezone === 'string' && input.timezone.trim()
      ? input.timezone.trim()
      : DEFAULT_TIMEZONE;

  if (!message) {
    errors.push({
      field: 'message',
      message: 'message is required'
    });
  } else if (message.length > MAX_MESSAGE_LENGTH) {
    errors.push({
      field: 'message',
      message: `message must not exceed ${MAX_MESSAGE_LENGTH} characters`
    });
  }

  if (!isValidDay(day)) {
    errors.push({
      field: 'day',
      message: 'day must be a valid date in YYYY-MM-DD format'
    });
  }

  if (!isValidTime(time)) {
    errors.push({
      field: 'time',
      message: 'time must be a valid time in HH:mm format'
    });
  }

  if (!isValidTimeZone(timezone)) {
    errors.push({
      field: 'timezone',
      message: 'timezone must be a valid IANA timezone'
    });
  }

  let maxAttempts = DEFAULT_MAX_ATTEMPTS;

  if (input.maxAttempts !== undefined) {
    if (
      !Number.isInteger(Number(input.maxAttempts)) ||
      Number(input.maxAttempts) < 1 ||
      Number(input.maxAttempts) > 20
    ) {
      errors.push({
        field: 'maxAttempts',
        message: 'maxAttempts must be an integer between 1 and 20'
      });
    } else {
      maxAttempts = Number(input.maxAttempts);
    }
  }

  if (errors.length > 0) {
    throw createValidationError(errors);
  }

  let scheduledAt;

  try {
    scheduledAt = calculateScheduledAt(day, time, timezone);
  } catch {
    throw createValidationError([
      {
        field: 'time',
        message: 'The selected day and time do not exist in the provided timezone'
      }
    ]);
  }

  if (scheduledAt.getTime() <= Date.now()) {
    throw createValidationError([
      {
        field: 'scheduledAt',
        message: 'The scheduled time must be in the future'
      }
    ]);
  }

  return {
    message,
    day,
    time,
    timezone,
    scheduledAt,
    maxAttempts
  };
}

module.exports = {
  DEFAULT_MAX_ATTEMPTS,
  DEFAULT_TIMEZONE,
  MAX_MESSAGE_LENGTH,
  isValidDay,
  isValidTime,
  validateScheduleMessageInput
};
