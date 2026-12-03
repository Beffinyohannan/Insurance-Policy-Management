process.env.MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/insurance_policy_test';

const test = require('node:test');
const assert = require('node:assert/strict');

const { validateEnv } = require('../config/env');
const {
  calculateScheduledAt,
  isValidTimeZone
} = require('../utils/timezone');
const {
  isValidDay,
  isValidTime,
  validateScheduleMessageInput
} = require('../modules/messages/message.validation');
const { buildExecutionKey } = require('../modules/messages/message.service');
const {
  buildDueFilter,
  calculateRetryDelay
} = require('../scheduler/scheduler.service');
const ecosystem = require('../../ecosystem.config');

test('calculateScheduledAt converts Asia/Kolkata local time to UTC', () => {
  const scheduledAt = calculateScheduledAt(
    '2030-01-15',
    '09:30',
    'Asia/Kolkata'
  );

  assert.equal(scheduledAt.toISOString(), '2030-01-15T04:00:00.000Z');
});

test('calculateScheduledAt respects daylight saving time offsets', () => {
  const summer = calculateScheduledAt(
    '2030-07-01',
    '12:00',
    'America/New_York'
  );
  const winter = calculateScheduledAt(
    '2030-01-01',
    '12:00',
    'America/New_York'
  );

  assert.equal(summer.toISOString(), '2030-07-01T16:00:00.000Z');
  assert.equal(winter.toISOString(), '2030-01-01T17:00:00.000Z');
});

test('calculateScheduledAt rejects a time inside a daylight saving gap', () => {
  assert.throws(
    () =>
      calculateScheduledAt(
        '2030-03-10',
        '02:30',
        'America/New_York'
      ),
    /do not exist/
  );
});

test('timezone validation rejects unknown IANA zones', () => {
  assert.equal(isValidTimeZone('Asia/Kolkata'), true);
  assert.equal(isValidTimeZone('Not/AZone'), false);
  assert.equal(isValidTimeZone(''), false);
});

test('day and time validation rejects impossible values', () => {
  assert.equal(isValidDay('2030-01-15'), true);
  assert.equal(isValidDay('2030-02-30'), false);
  assert.equal(isValidTime('09:30'), true);
  assert.equal(isValidTime('24:00'), false);
  assert.equal(isValidTime('9:30'), false);
});

test('schedule validation normalizes input and applies defaults', () => {
  const result = validateScheduleMessageInput({
    message: '  Policy renewal reminder  ',
    day: '2030-01-15',
    time: '09:30'
  });

  assert.equal(result.message, 'Policy renewal reminder');
  assert.equal(result.day, '2030-01-15');
  assert.equal(result.time, '09:30');
  assert.equal(result.timezone, 'Asia/Kolkata');
  assert.equal(result.maxAttempts, 3);
  assert.equal(result.scheduledAt.toISOString(), '2030-01-15T04:00:00.000Z');
});

test('schedule validation reports all invalid fields', () => {
  assert.throws(
    () =>
      validateScheduleMessageInput({
        message: '',
        day: '2030-02-30',
        time: '25:00',
        timezone: 'Not/AZone',
        maxAttempts: 0
      }),
    (error) => {
      assert.equal(error.statusCode, 400);
      assert.equal(error.code, 'VALIDATION_ERROR');
      assert.deepEqual(
        error.errors.map((item) => item.field),
        ['message', 'day', 'time', 'timezone', 'maxAttempts']
      );
      return true;
    }
  );
});

test('schedule validation rejects past times', () => {
  assert.throws(
    () =>
      validateScheduleMessageInput({
        message: 'Past reminder',
        day: '2020-01-15',
        time: '09:30'
      }),
    (error) => {
      assert.equal(error.code, 'VALIDATION_ERROR');
      assert.equal(error.errors[0].field, 'scheduledAt');
      return true;
    }
  );
});

test('executionKey is deterministic for the same schedule', () => {
  const payload = {
    message: 'Reminder',
    day: '2030-01-15',
    time: '09:30',
    timezone: 'Asia/Kolkata'
  };

  assert.equal(buildExecutionKey(payload), buildExecutionKey({ ...payload }));
  assert.notEqual(
    buildExecutionKey(payload),
    buildExecutionKey({ ...payload, time: '09:31' })
  );
});

test('retry delay uses exponential backoff and a maximum', () => {
  assert.equal(calculateRetryDelay(1), 30000);
  assert.equal(calculateRetryDelay(2), 60000);
  assert.equal(calculateRetryDelay(3), 120000);
  assert.equal(calculateRetryDelay(20), 3600000);
});

test('due filter only selects pending schedules with attempts remaining', () => {
  const now = new Date('2030-01-15T00:00:00.000Z');
  const filter = buildDueFilter(now);

  assert.equal(filter.status, 'pending');
  assert.deepEqual(filter.scheduledAt, { $lte: now });
  assert.ok(filter.$and[1].$expr);
  assert.equal(filter.$and[1].$expr.$lt[0], '$attempts');
  assert.equal(filter.$and[1].$expr.$lt[1], '$maxAttempts');
});

test('validateEnv applies scheduler defaults', () => {
  const config = validateEnv({
    MONGODB_URI: 'mongodb://127.0.0.1:27017/insurance_policy_test'
  });

  assert.equal(config.schedulerPollIntervalMs, 5000);
  assert.equal(config.schedulerBatchSize, 20);
  assert.equal(config.schedulerLockTimeoutMs, 60000);
  assert.equal(config.schedulerRetryBaseDelayMs, 30000);
  assert.equal(config.schedulerRetryMaxDelayMs, 3600000);
});

test('PM2 ecosystem includes the message scheduler process', () => {
  assert.equal(ecosystem.apps.length, 3);

  const scheduler = ecosystem.apps.find(
    (app) => app.name === 'insurance-policy-message-scheduler'
  );

  assert.equal(scheduler.script, './src/scheduler/message.scheduler.js');
  assert.equal(scheduler.exec_mode, 'fork');
  assert.equal(scheduler.instances, 1);
});
