const mongoose = require('mongoose');
const { baseSchemaOptions } = require('./modelHelpers');

const messageSchema = new mongoose.Schema(
  {
    message: {
      type: String,
      required: [true, 'message is required'],
      trim: true
    },
    scheduledMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ScheduledMessage',
      required: [true, 'scheduledMessageId is required'],
      unique: true
    },
    executionKey: {
      type: String,
      required: [true, 'executionKey is required'],
      unique: true,
      trim: true
    },
    scheduledAt: {
      type: Date,
      required: [true, 'scheduledAt is required']
    },
    insertedAt: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  baseSchemaOptions
);

messageSchema.index({ insertedAt: -1 });

module.exports = mongoose.model('Message', messageSchema);
