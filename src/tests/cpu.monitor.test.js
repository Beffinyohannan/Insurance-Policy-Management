process.env.MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/insurance_policy_test';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEnv } = require('../config/env');
const { calculateCpuUsage } = require('../monitors/cpu.usage');
const ecosystem = require('../../ecosystem.config');

test('calculateCpuUsage computes aggregate usage from CPU time deltas', () => {
  const previous = [
    { idle: 100, total: 200 },
    { idle: 200, total: 400 }
  ];
  const current = [
    { idle: 150, total: 300 },
    { idle: 250, total: 500 }
  ];

  assert.equal(calculateCpuUsage(previous, current), 50);
});

test('calculateCpuUsage returns zero without time deltas', () => {
  const snapshot = [{ idle: 100, total: 200 }];

  assert.equal(calculateCpuUsage(snapshot, snapshot), 0);
  assert.equal(calculateCpuUsage([], snapshot), 0);
  assert.equal(calculateCpuUsage(undefined, snapshot), 0);
});

test('calculateCpuUsage clamps usage to a valid percentage', () => {
  const previous = [{ idle: 0, total: 100 }];

  assert.equal(calculateCpuUsage(previous, [{ idle: 0, total: 200 }]), 100);
  assert.equal(calculateCpuUsage(previous, [{ idle: 200, total: 200 }]), 0);
});

test('validateEnv applies CPU monitor defaults', () => {
  const config = validateEnv({
    MONGODB_URI: 'mongodb://127.0.0.1:27017/insurance_policy_test'
  });

  assert.equal(config.cpuMonitorIntervalMs, 5000);
  assert.equal(config.cpuMonitorThresholdPercent, 80);
  assert.equal(config.cpuMonitorSustainedSamples, 3);
});

test('validateEnv rejects an invalid CPU threshold', () => {
  assert.throws(
    () =>
      validateEnv({
        MONGODB_URI: 'mongodb://127.0.0.1:27017/insurance_policy_test',
        CPU_MONITOR_THRESHOLD_PERCENT: '101'
      }),
    /CPU_MONITOR_THRESHOLD_PERCENT must be an integer between 1 and 100/
  );
});

test('PM2 ecosystem defines separate API and CPU monitor processes', () => {
  assert.equal(ecosystem.apps.length, 3);

  const api = ecosystem.apps.find((app) => app.name === 'insurance-policy-api');
  const monitor = ecosystem.apps.find(
    (app) => app.name === 'insurance-policy-cpu-monitor'
  );

  assert.equal(api.script, './src/server.js');
  assert.equal(api.exec_mode, 'fork');
  assert.equal(api.instances, 1);
  assert.equal(monitor.script, './src/monitors/cpu.monitor.js');
  assert.equal(monitor.exec_mode, 'fork');
  assert.equal(monitor.instances, 1);
});
