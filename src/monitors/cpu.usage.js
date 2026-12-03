const os = require('os');

function takeCpuSnapshot() {
  return os.cpus().map((cpu) => ({
    idle: cpu.times.idle,
    total: Object.values(cpu.times).reduce((sum, value) => sum + value, 0)
  }));
}

function calculateCpuUsage(previousSnapshot, currentSnapshot) {
  if (
    !Array.isArray(previousSnapshot) ||
    !Array.isArray(currentSnapshot) ||
    previousSnapshot.length === 0 ||
    currentSnapshot.length === 0
  ) {
    return 0;
  }

  const length = Math.min(previousSnapshot.length, currentSnapshot.length);
  let idleDelta = 0;
  let totalDelta = 0;

  for (let index = 0; index < length; index += 1) {
    const previous = previousSnapshot[index];
    const current = currentSnapshot[index];
    const currentIdleDelta = current.idle - previous.idle;
    const currentTotalDelta = current.total - previous.total;

    if (currentIdleDelta >= 0 && currentTotalDelta >= 0) {
      idleDelta += currentIdleDelta;
      totalDelta += currentTotalDelta;
    }
  }

  if (totalDelta <= 0) {
    return 0;
  }

  const usage = (1 - idleDelta / totalDelta) * 100;
  const clamped = Math.min(100, Math.max(0, usage));

  return Number(clamped.toFixed(2));
}

function getLoadAverage() {
  return os.loadavg().map((value) => Number(value.toFixed(2)));
}

module.exports = {
  calculateCpuUsage,
  getLoadAverage,
  takeCpuSnapshot
};
