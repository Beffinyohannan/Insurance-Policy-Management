const os = require('os');
const ScheduledMessage = require('../models/scheduledMessage.model');
const Message = require('../models/message.model');
const env = require('../config/env');

const WORKER_ID = `${os.hostname()}-${process.pid}`;

function buildDueFilter(nowDate) {
  return {
    status: 'pending',
    scheduledAt: { $lte: nowDate },
    $and: [
      {
        $or: [
          { nextAttemptAt: { $exists: false } },
          { nextAttemptAt: null },
          { nextAttemptAt: { $lte: nowDate } }
        ]
      },
      {
        $expr: { $lt: ['$attempts', '$maxAttempts'] }
      }
    ]
  };
}

function calculateRetryDelay(attempts) {
  const exponent = Math.max(0, attempts - 1);
  return Math.min(
    env.schedulerRetryBaseDelayMs * 2 ** exponent,
    env.schedulerRetryMaxDelayMs
  );
}

function truncateError(error) {
  const message = error && error.message ? error.message : String(error);
  return message.slice(0, 1000);
}

async function recoverExpiredLocks(nowDate = new Date()) {
  const expiredFilter = {
    status: 'processing',
    lockUntil: { $lte: nowDate }
  };

  const exhausted = await ScheduledMessage.updateMany(
    {
      ...expiredFilter,
      $expr: { $gte: ['$attempts', '$maxAttempts'] }
    },
    {
      $set: {
        status: 'failed',
        failedAt: nowDate,
        lastError: 'Processing lock expired after maximum attempts'
      },
      $unset: {
        lockedAt: 1,
        lockUntil: 1,
        lockedBy: 1,
        nextAttemptAt: 1
      }
    }
  );

  const requeued = await ScheduledMessage.updateMany(
    {
      ...expiredFilter,
      $expr: { $lt: ['$attempts', '$maxAttempts'] }
    },
    {
      $set: {
        status: 'pending',
        nextAttemptAt: nowDate,
        lastError: 'Processing lock expired before completion'
      },
      $unset: {
        lockedAt: 1,
        lockUntil: 1,
        lockedBy: 1
      }
    }
  );

  return {
    failed: exhausted.modifiedCount,
    requeued: requeued.modifiedCount
  };
}

async function claimNextSchedule(nowDate = new Date()) {
  return ScheduledMessage.findOneAndUpdate(
    buildDueFilter(nowDate),
    {
      $set: {
        status: 'processing',
        lockedAt: nowDate,
        lockUntil: new Date(nowDate.getTime() + env.schedulerLockTimeoutMs),
        lockedBy: WORKER_ID
      },
      $inc: { attempts: 1 },
      $unset: {
        lastError: 1,
        nextAttemptAt: 1
      }
    },
    {
      new: true,
      sort: { scheduledAt: 1, _id: 1 }
    }
  ).lean();
}

async function markCompleted(schedule, completedAt = new Date()) {
  await ScheduledMessage.updateOne(
    {
      _id: schedule._id,
      status: 'processing'
    },
    {
      $set: {
        status: 'completed',
        completedAt
      },
      $unset: {
        lockedAt: 1,
        lockUntil: 1,
        lockedBy: 1,
        lastError: 1,
        nextAttemptAt: 1
      }
    }
  );
}

async function markFailedOrRetry(schedule, error) {
  const nowDate = new Date();
  const lastError = truncateError(error);

  if (schedule.attempts >= schedule.maxAttempts) {
    await ScheduledMessage.updateOne(
      {
        _id: schedule._id,
        status: 'processing'
      },
      {
        $set: {
          status: 'failed',
          failedAt: nowDate,
          lastError
        },
        $unset: {
          lockedAt: 1,
          lockUntil: 1,
          lockedBy: 1,
          nextAttemptAt: 1
        }
      }
    );

    return {
      scheduleId: String(schedule._id),
      status: 'failed',
      attempts: schedule.attempts,
      error: lastError
    };
  }

  const retryDelayMs = calculateRetryDelay(schedule.attempts);
  const nextAttemptAt = new Date(nowDate.getTime() + retryDelayMs);

  await ScheduledMessage.updateOne(
    {
      _id: schedule._id,
      status: 'processing'
    },
    {
      $set: {
        status: 'pending',
        nextAttemptAt,
        lastError
      },
      $unset: {
        lockedAt: 1,
        lockUntil: 1,
        lockedBy: 1
      }
    }
  );

  return {
    scheduleId: String(schedule._id),
    status: 'retrying',
    attempts: schedule.attempts,
    retryDelayMs,
    nextAttemptAt: nextAttemptAt.toISOString(),
    error: lastError
  };
}

async function processClaimedSchedule(schedule) {
  try {
    try {
      await Message.create({
        message: schedule.message,
        scheduledMessageId: schedule._id,
        executionKey: schedule.executionKey,
        scheduledAt: schedule.scheduledAt,
        insertedAt: new Date()
      });
    } catch (error) {
      if (!error || error.code !== 11000) {
        throw error;
      }
    }

    const completedAt = new Date();
    await markCompleted(schedule, completedAt);

    return {
      scheduleId: String(schedule._id),
      status: 'completed',
      attempts: schedule.attempts,
      completedAt: completedAt.toISOString()
    };
  } catch (error) {
    return markFailedOrRetry(schedule, error);
  }
}

async function processDueSchedules({
  limit = env.schedulerBatchSize,
  now = new Date()
} = {}) {
  const recovered = await recoverExpiredLocks(now);
  const processed = [];

  for (let index = 0; index < limit; index += 1) {
    const schedule = await claimNextSchedule(new Date());

    if (!schedule) {
      break;
    }

    processed.push(await processClaimedSchedule(schedule));
  }

  return {
    recovered,
    processed
  };
}

module.exports = {
  WORKER_ID,
  buildDueFilter,
  calculateRetryDelay,
  claimNextSchedule,
  processClaimedSchedule,
  processDueSchedules,
  recoverExpiredLocks
};
