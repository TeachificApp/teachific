/**
 * Presentation-only scheduling for block.data. This is not authorization or an
 * embargo: clients can inspect payloads and change their own clocks.
 */
export type Course360VisibilitySchedule =
  | { mode: "always"; startsAt?: number | null; endsAt?: number | null }
  | { mode: "range"; startsAt: number | null; endsAt: number | null };

const MAX_DATE_MS = 8_640_000_000_000_000;

export function isCourse360VisibilityTimestamp(
  value: unknown
): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    Math.abs(value) <= MAX_DATE_MS
  );
}

function scheduleRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Missing schedules and explicit Always show ignore retained range metadata. */
export function getCourse360VisibilityIssue(
  data: Record<string, unknown>
): string | null {
  if (data.visibilitySchedule === undefined) return null;
  const schedule = scheduleRecord(data.visibilitySchedule);
  if (!schedule || (schedule.mode !== "always" && schedule.mode !== "range")) {
    return "Choose Always show or Set date range for published visibility.";
  }
  if (schedule.mode === "always") return null;
  if (!isCourse360VisibilityTimestamp(schedule.startsAt)) {
    return "Enter a valid start date and time. Dates must be valid UTC millisecond timestamps.";
  }
  if (!isCourse360VisibilityTimestamp(schedule.endsAt)) {
    return "Enter a valid removal date and time. Both dates are required for a date range.";
  }
  if (schedule.endsAt <= schedule.startsAt) {
    return "The removal date and time must be after the start date and time.";
  }
  return null;
}

/** Only visibilitySchedule is consulted; legacy visibility/manual hide keys are untouched. */
export function isCourse360BlockVisible(
  data: Record<string, unknown>,
  now: number
): boolean {
  if (getCourse360VisibilityIssue(data) !== null) return false;
  const schedule = scheduleRecord(data.visibilitySchedule);
  if (!schedule || schedule.mode === "always") return true;
  return (
    Number.isFinite(now) &&
    (schedule.startsAt as number) <= now &&
    now < (schedule.endsAt as number)
  );
}

/** The next strictly-future transition, or null when no transition remains. */
export function nextCourse360VisibilityBoundary(
  data: Record<string, unknown>,
  now: number
): number | null {
  if (!Number.isFinite(now) || getCourse360VisibilityIssue(data) !== null)
    return null;
  const schedule = scheduleRecord(data.visibilitySchedule);
  if (!schedule || schedule.mode !== "range") return null;
  const startsAt = schedule.startsAt as number;
  const endsAt = schedule.endsAt as number;
  return now < startsAt ? startsAt : now < endsAt ? endsAt : null;
}

/**
 * Strict browser-local YYYY-MM-DDTHH:mm -> numeric UTC milliseconds.
 * Rejects normalization (invalid days/months/hours and nonexistent DST times).
 * Repeated fall-back times use Date's deterministic earlier occurrence. The UI
 * explains that choice; existing timestamps are never reparsed until edited.
 * No clock/network/global state is changed. The host's local timezone is used.
 */
export function parseCourse360LocalDateTime(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const [year, month, day, hour, minute] = [
    yearText,
    monthText,
    dayText,
    hourText,
    minuteText,
  ].map(Number);
  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59
  )
    return null;

  // ISO local parsing avoids the Date constructor's special treatment of years 00–99.
  const date = new Date(`${value}:00`);
  const timestamp = date.getTime();
  if (
    !isCourse360VisibilityTimestamp(timestamp) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  )
    return null;
  return timestamp;
}

/** Local minute display only; do not use this to round stored UTC timestamps. */
export function formatCourse360LocalDateTime(value: unknown): string {
  if (!isCourse360VisibilityTimestamp(value)) return "";
  const date = new Date(value);
  const year = date.getFullYear();
  if (year < 1 || year > 9999) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${String(year).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
