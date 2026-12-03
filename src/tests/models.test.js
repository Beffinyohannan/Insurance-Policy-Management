const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Agent = require('../models/agent.model');
const User = require('../models/user.model');
const UserAccount = require('../models/userAccount.model');
const LOB = require('../models/lob.model');
const Carrier = require('../models/carrier.model');
const Policy = require('../models/policy.model');
const ScheduledMessage = require('../models/scheduledMessage.model');
const Message = require('../models/message.model');

function hasIndex(model, fields, options = {}) {
  return model.schema.indexes().some(([indexFields, indexOptions]) => {
    return (
      JSON.stringify(indexFields) === JSON.stringify(fields) &&
      Object.entries(options).every(([key, value]) => indexOptions[key] === value)
    );
  });
}

function validPolicy(overrides = {}) {
  return {
    policyNumber: 'POL-1001',
    policyStartDate: new Date('2026-01-01T00:00:00.000Z'),
    policyEndDate: new Date('2027-01-01T00:00:00.000Z'),
    policyCategoryId: new mongoose.Types.ObjectId(),
    companyId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    ...overrides
  };
}

test('business models use the specified collection names', () => {
  assert.equal(Agent.modelName, 'Agent');
  assert.equal(User.modelName, 'User');
  assert.equal(UserAccount.modelName, 'UserAccount');
  assert.equal(LOB.modelName, 'LOB');
  assert.equal(Carrier.modelName, 'Carrier');
  assert.equal(Policy.modelName, 'Policy');
});

test('business models expose only the specified business fields', () => {
  assert.equal(Agent.schema.path('agentCode'), undefined);
  assert.equal(UserAccount.schema.path('accountNumber'), undefined);
  assert.equal(Policy.schema.path('premium'), undefined);
  assert.equal(Policy.schema.path('policyNumber').instance, 'String');
});

test('User references Agent and UserAccount', () => {
  assert.equal(User.schema.path('agentId').options.ref, 'Agent');
  assert.equal(User.schema.path('userAccountId').options.ref, 'UserAccount');
  assert.equal(hasIndex(User, { agentId: 1 }), true);
  assert.equal(hasIndex(User, { userAccountId: 1 }), true);
});

test('Policy references User, LOB, and Carrier with stable identifiers', () => {
  assert.equal(Policy.schema.path('userId').options.ref, 'User');
  assert.equal(Policy.schema.path('policyCategoryId').options.ref, 'LOB');
  assert.equal(Policy.schema.path('companyId').options.ref, 'Carrier');
  assert.equal(hasIndex(Policy, { policyNumber: 1 }, { unique: true }), true);
  assert.equal(hasIndex(Policy, { userId: 1, policyStartDate: -1 }), true);
  assert.equal(
    hasIndex(Policy, { userId: 1, policyCategoryId: 1, companyId: 1 }),
    true
  );
});

test('dimension models support optional unique source keys', () => {
  const dimensions = [Agent, UserAccount, LOB, Carrier, User];

  for (const model of dimensions) {
    assert.equal(
      hasIndex(model, { sourceKey: 1 }, { unique: true, sparse: true }),
      true
    );
  }
});

test('User email is normalized, unique, sparse, and optional', () => {
  const user = new User({
    firstName: 'Jane',
    email: '  JANE@EXAMPLE.COM  '
  });

  assert.equal(user.email, 'jane@example.com');
  assert.equal(user.validateSync(), undefined);
  assert.equal(
    hasIndex(User, { email: 1 }, { unique: true, sparse: true }),
    true
  );

  const userWithoutEmail = new User({ firstName: 'John', email: '' });
  assert.equal(userWithoutEmail.email, undefined);
  assert.equal(userWithoutEmail.validateSync(), undefined);
});

test('Policy validates required relationships and date order', () => {
  const policy = new Policy(validPolicy());
  assert.equal(policy.validateSync(), undefined);

  policy.policyEndDate = new Date('2025-12-31T00:00:00.000Z');
  const validationError = policy.validateSync();

  assert.equal(Boolean(validationError), true);
  assert.match(
    validationError.errors.policyEndDate.message,
    /on or after policyStartDate/
  );
});

test('ScheduledMessage supports persistent scheduling metadata', () => {
  const scheduledMessage = new ScheduledMessage({
    message: 'Policy renewal reminder',
    day: '2026-12-05',
    time: '10:30',
    scheduledAt: new Date('2026-12-05T05:00:00.000Z'),
    executionKey: 'renewal-2026-12-05-10-30'
  });

  assert.equal(scheduledMessage.timezone, 'Asia/Kolkata');
  assert.equal(scheduledMessage.status, 'pending');
  assert.equal(scheduledMessage.attempts, 0);
  assert.equal(scheduledMessage.maxAttempts, 3);
  assert.equal(scheduledMessage.validateSync(), undefined);
  assert.equal(hasIndex(ScheduledMessage, { executionKey: 1 }, { unique: true }), true);
});

test('Message prevents duplicate execution with unique keys', () => {
  assert.equal(Message.schema.path('scheduledMessageId').options.ref, 'ScheduledMessage');
  assert.equal(
    hasIndex(Message, { scheduledMessageId: 1 }, { unique: true }),
    true
  );
  assert.equal(hasIndex(Message, { executionKey: 1 }, { unique: true }), true);
});
