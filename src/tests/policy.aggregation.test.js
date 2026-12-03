const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const {
  buildPolicyAggregationPipeline
} = require('../modules/policies/policy.aggregation');
const { mapAggregatedUser } = require('../modules/policies/policy.mapper');

test('aggregation pipeline uses lookup, unwind, group, project, and sort stages', () => {
  const pipeline = buildPolicyAggregationPipeline();
  const operators = pipeline.map((stage) => Object.keys(stage)[0]);
  const lookups = pipeline
    .filter((stage) => stage.$lookup)
    .map((stage) => stage.$lookup.from);

  assert.deepEqual(operators, [
    '$lookup',
    '$unwind',
    '$lookup',
    '$unwind',
    '$lookup',
    '$unwind',
    '$group',
    '$project',
    '$sort'
  ]);
  assert.deepEqual(lookups, ['users', 'lobs', 'carriers']);
  assert.equal(pipeline[6].$group.totalPolicies.$sum, 1);
  assert.equal(pipeline[6].$group.categories.$addToSet, '$category.category_name');
  assert.equal(pipeline[6].$group.carriers.$addToSet, '$carrier.company_name');
  assert.equal(pipeline[6].$group.policies.$push.policyNumber, '$policyNumber');
  assert.equal(pipeline[7].$project.userId, '$_id');
  assert.equal(pipeline[8].$sort.totalPolicies, -1);
});

test('mapAggregatedUser formats grouped aggregation output', () => {
  const userId = new mongoose.Types.ObjectId();
  const policyId = new mongoose.Types.ObjectId();

  const result = mapAggregatedUser({
    userId,
    firstName: 'Jane',
    email: 'jane@example.com',
    userType: 'primary',
    totalPolicies: 1,
    categories: ['Health', null],
    carriers: ['Acme', null],
    policies: [
      {
        policyId,
        policyNumber: 'POL-1001',
        policyStartDate: new Date('2026-01-01T00:00:00.000Z'),
        policyEndDate: new Date('2027-01-01T00:00:00.000Z'),
        category: 'Health',
        carrier: 'Acme'
      }
    ]
  });

  assert.equal(result.userId, String(userId));
  assert.equal(result.firstName, 'Jane');
  assert.equal(result.email, 'jane@example.com');
  assert.equal(result.totalPolicies, 1);
  assert.deepEqual(result.categories, ['Health']);
  assert.deepEqual(result.carriers, ['Acme']);
  assert.equal(result.policies[0].policyId, String(policyId));
  assert.equal(result.policies[0].policyNumber, 'POL-1001');
  assert.equal(
    result.policies[0].policyStartDate,
    '2026-01-01T00:00:00.000Z'
  );
});

test('mapAggregatedUser handles an empty aggregation group', () => {
  const result = mapAggregatedUser({
    userId: new mongoose.Types.ObjectId(),
    totalPolicies: 0,
    categories: [],
    carriers: [],
    policies: []
  });

  assert.equal(result.firstName, null);
  assert.equal(result.email, null);
  assert.equal(result.userType, null);
  assert.equal(result.totalPolicies, 0);
  assert.deepEqual(result.categories, []);
  assert.deepEqual(result.carriers, []);
  assert.deepEqual(result.policies, []);
});
