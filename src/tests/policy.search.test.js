const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const {
  normalizeEmail,
  validatePolicySearchQuery
} = require('../modules/policies/policy.validation');
const { mapPolicySearchResult } = require('../modules/policies/policy.mapper');

test('policy search validation requires username', () => {
  assert.throws(
    () => validatePolicySearchQuery({}),
    (error) => {
      assert.equal(error.statusCode, 400);
      assert.equal(error.code, 'VALIDATION_ERROR');
      assert.equal(error.errors[0].field, 'username');
      return true;
    }
  );
});

test('policy search validation rejects invalid email', () => {
  assert.throws(
    () => validatePolicySearchQuery({ username: 'not-an-email' }),
    (error) => {
      assert.equal(error.statusCode, 400);
      assert.match(error.errors[0].message, /valid email/);
      return true;
    }
  );
});

test('policy search validation trims and lowercases email', () => {
  const email = validatePolicySearchQuery({ username: '  JANE@EXAMPLE.COM ' });

  assert.equal(email, 'jane@example.com');
  assert.equal(normalizeEmail(' TEST@EXAMPLE.COM '), 'test@example.com');
});

test('policy search mapper returns user, agent, account, carrier, and category details', () => {
  const userId = new mongoose.Types.ObjectId();
  const agentId = new mongoose.Types.ObjectId();
  const accountId = new mongoose.Types.ObjectId();
  const policyId = new mongoose.Types.ObjectId();
  const categoryId = new mongoose.Types.ObjectId();
  const carrierId = new mongoose.Types.ObjectId();

  const result = mapPolicySearchResult(
    {
      _id: userId,
      firstName: 'Jane',
      dob: new Date('1990-01-01T00:00:00.000Z'),
      address: '1 Main Street',
      phone: '555-0100',
      state: 'Kerala',
      zipCode: '682001',
      email: 'jane@example.com',
      gender: 'female',
      userType: 'primary',
      agentId: {
        _id: agentId,
        agentName: 'Agent A'
      },
      userAccountId: {
        _id: accountId,
        accountName: 'Account A'
      }
    },
    [
      {
        _id: policyId,
        policyNumber: 'POL-1001',
        policyStartDate: new Date('2026-01-01T00:00:00.000Z'),
        policyEndDate: new Date('2027-01-01T00:00:00.000Z'),
        policyCategoryId: {
          _id: categoryId,
          category_name: 'Health'
        },
        companyId: {
          _id: carrierId,
          company_name: 'Acme'
        }
      }
    ]
  );

  assert.equal(result.user.id, String(userId));
  assert.equal(result.user.agent.id, String(agentId));
  assert.equal(result.user.agent.agentName, 'Agent A');
  assert.equal(result.user.userAccount.id, String(accountId));
  assert.equal(result.policyCount, 1);
  assert.equal(result.policies[0].id, String(policyId));
  assert.equal(result.policies[0].category.category_name, 'Health');
  assert.equal(result.policies[0].carrier.company_name, 'Acme');
  assert.equal(
    result.policies[0].policyStartDate,
    '2026-01-01T00:00:00.000Z'
  );
});

test('policy search mapper returns null optional relationships', () => {
  const result = mapPolicySearchResult(
    {
      _id: new mongoose.Types.ObjectId(),
      firstName: 'John',
      email: 'john@example.com',
      agentId: null,
      userAccountId: null
    },
    []
  );

  assert.equal(result.user.agent, null);
  assert.equal(result.user.userAccount, null);
  assert.equal(result.policyCount, 0);
  assert.deepEqual(result.policies, []);
});
