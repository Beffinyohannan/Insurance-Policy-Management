function toIsoDate(value) {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function mapScheduledMessage(schedule) {
  return {
    id: String(schedule._id),
    message: schedule.message,
    day: schedule.day,
    time: schedule.time,
    timezone: schedule.timezone,
    scheduledAt: toIsoDate(schedule.scheduledAt),
    status: schedule.status,
    attempts: schedule.attempts,
    maxAttempts: schedule.maxAttempts,
    nextAttemptAt: toIsoDate(schedule.nextAttemptAt),
    lastError: schedule.lastError || null,
    completedAt: toIsoDate(schedule.completedAt),
    failedAt: toIsoDate(schedule.failedAt),
    createdAt: toIsoDate(schedule.createdAt),
    updatedAt: toIsoDate(schedule.updatedAt)
  };
}

module.exports = {
  mapScheduledMessage
};
