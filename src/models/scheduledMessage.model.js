const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./modelHelpers');

const SCHEDULE_STATUSES = ['pending', 'processing', 'completed', 'failed'];

const scheduledMessageSchema = new mongoose.Schema(
  {
    message: {
      type: String,
      required: [true, 'message is required'],
      trim: true
    },
    day: {
      type: String,
      required: [true, 'day is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'day must use YYYY-MM-DD format']
    },
    time: {
      type: String,
      required: [true, 'time is required'],
      match: [/^\d{2}:\d{2}$/, 'time must use HH:mm format']
    },
    timezone: {
      type: String,
      required: [true, 'timezone is required'],
      default: 'Asia/Kolkata',
      trim: true
    },
    scheduledAt: {
      type: Date,
      required: [true, 'scheduledAt is required']
    },
    status: {
      type: String,
      enum: SCHEDULE_STATUSES,
      default: 'pending'
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0
    },
    maxAttempts: {
      type: Number,
      default: 3,
      min: 1
    },
    executionKey: {
      type: String,
      required: [true, 'executionKey is required'],
      unique: true,
      trim: true
    },
    lockedAt: {
      type: Date
    },
    lockUntil: {
      type: Date
    },
    lockedBy: {
      type: String,
      trim: true
    },
    nextAttemptAt: {
      type: Date
    },
    lastError: {
      type: String,
      trim: true
    },
    completedAt: {
      type: Date
    },
    failedAt: {
      type: Date
    }
  },
  baseSchemaOptions
);

scheduledMessageSchema.index({ status: 1, scheduledAt: 1 });
scheduledMessageSchema.index({ status: 1, nextAttemptAt: 1 });
scheduledMessageSchema.index({ status: 1, lockUntil: 1 });

module.exports = mongoose.model('ScheduledMessage', scheduledMessageSchema);
module.exports.SCHEDULE_STATUSES = SCHEDULE_STATUSES;
