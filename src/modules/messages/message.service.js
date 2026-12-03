const crypto = require('crypto');
const mongoose = require('mongoose');
const ScheduledMessage = require('../../models/scheduledMessage.model');
const { validateScheduleMessageInput } = require('./message.validation');
const { mapScheduledMessage } = require('./message.mapper');

function buildExecutionKey({ day, time, timezone, message }) {
  return crypto
    .createHash('sha256')
    .update(`${day}|${time}|${timezone}|${message}`)
    .digest('hex');
}

function createScheduleConflictError() {
  const error = new Error('A schedule with the same message and time already exists');
  error.statusCode = 409;
  error.code = 'SCHEDULE_EXISTS';
  error.errors = [
    {
      field: 'executionKey',
      message: 'Duplicate schedule detected'
    }
  ];
  return error;
}

function createScheduleNotFoundError(id) {
  const error = new Error('Scheduled message not found');
  error.statusCode = 404;
  error.code = 'SCHEDULE_NOT_FOUND';
  error.errors = [
    {
      field: 'id',
      message: `No scheduled message found for ${id}`
    }
  ];
  return error;
}

async function createScheduledMessage(input) {
  const payload = validateScheduleMessageInput(input);
  const executionKey = buildExecutionKey(payload);

  try {
    const schedule = await ScheduledMessage.create({
      ...payload,
      executionKey
    });

    return mapScheduledMessage(schedule);
  } catch (error) {
    if (error && error.code === 11000) {
      throw createScheduleConflictError();
    }

    throw error;
  }
}

async function getScheduledMessageById(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw createScheduleNotFoundError(id);
  }

  const schedule = await ScheduledMessage.findById(id).lean();

  if (!schedule) {
    throw createScheduleNotFoundError(id);
  }

  return mapScheduledMessage(schedule);
}

module.exports = {
  buildExecutionKey,
  createScheduledMessage,
  getScheduledMessageById
};
