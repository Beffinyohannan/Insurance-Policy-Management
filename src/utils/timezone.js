const formatterCache = new Map();

function getFormatter(timeZone) {
  if (!formatterCache.has(timeZone)) {
    formatterCache.set(
      timeZone,
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
      })
    );
  }

  return formatterCache.get(timeZone);
}

function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone.trim()) {
    return false;
  }

  try {
    getFormatter(timeZone.trim()).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function getZonedDateTimeParts(date, timeZone) {
  const parts = getFormatter(timeZone).formatToParts(date);
  const values = {};

  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  }

  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second
  };
}

function getTimeZoneOffsetMs(date, timeZone) {
  const parts = getZonedDateTimeParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );

  return asUtc - date.getTime();
}

function zonedDateTimeToUtc({ year, month, day, hour, minute }, timeZone) {
  const targetTimestamp = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let timestamp = targetTimestamp;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const offset = getTimeZoneOffsetMs(new Date(timestamp), timeZone);
    const adjustedTimestamp = targetTimestamp - offset;

    if (adjustedTimestamp === timestamp) {
      break;
    }

    timestamp = adjustedTimestamp;
  }

  const result = new Date(timestamp);
  const localParts = getZonedDateTimeParts(result, timeZone);

  if (
    localParts.year !== year ||
    localParts.month !== month ||
    localParts.day !== day ||
    localParts.hour !== hour ||
    localParts.minute !== minute
  ) {
    throw new Error('The local date and time do not exist in the selected timezone');
  }

  return result;
}

function calculateScheduledAt(day, time, timeZone) {
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);

  return zonedDateTimeToUtc(
    {
      year,
      month,
      day: dayOfMonth,
      hour,
      minute
    },
    timeZone
  );
}

module.exports = {
  calculateScheduledAt,
  getZonedDateTimeParts,
  isValidTimeZone,
  zonedDateTimeToUtc
};
