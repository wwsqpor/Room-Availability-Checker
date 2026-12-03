// Room availability rule engine.
// Pure functions only: no clock access, no mutation of the inputs. Times are whole minutes since 00:00.

export const MINUTES_PER_DAY = 1440;
export const MAX_DURATION_MINUTES = 120;

export type Booking = { id: string; start: number; end: number; student: string };

export type ReasonCode =
  | 'OK'
  | 'START_INVALID'
  | 'DURATION_INVALID'
  | 'START_NOT_FUTURE'
  | 'DURATION_OUT_OF_RANGE'
  | 'OUTSIDE_HOURS'
  | 'ROOM_BLOCKED'
  | 'OVERLAP';

export type InvalidCode = Exclude<ReasonCode, 'OK' | 'ROOM_BLOCKED' | 'OVERLAP'>;

export type ValidationResult =
  | { ok: true }
  | { ok: false; code: InvalidCode; reason: string };

export type OpeningHours = { openFrom?: number; openTo?: number };

// ---------- formatting ----------

export const formatTime = (totalMinutes: number): string => {
  if (!Number.isFinite(totalMinutes)) return '--:--';
  const clamped = ((totalMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

// Like formatTime, but shows the end of the day as 24:00 instead of 00:00.
const formatBoundary = (minutes: number): string =>
  minutes === MINUTES_PER_DAY ? '24:00' : formatTime(minutes);

// Latest end time that keeps a booking within the maximum duration, capped at the end of the day.
const latestAllowedEnd = (start: number): number =>
  Math.min(start + MAX_DURATION_MINUTES, MINUTES_PER_DAY);

export const formatDuration = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m} min`;
};

// ---------- overlap ----------

// Half-open intervals [start, end): back-to-back bookings do not overlap.
export const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number): boolean =>
  aStart < bEnd && bStart < aEnd;

export const findConflicts = (
  start: number,
  end: number,
  bookings: readonly Booking[],
): Booking[] =>
  bookings
    .filter((b) => overlaps(start, end, b.start, b.end))
    .map((b) => ({ ...b })) // copies, so callers can never change the stored bookings
    .sort((a, b) => a.start - b.start || a.end - b.end);

export const collidesWithAny = (
  start: number,
  end: number,
  bookings: readonly { start: number; end: number }[],
): boolean => bookings.some((b) => overlaps(start, end, b.start, b.end));

// ---------- input validation ----------

const invalid = (code: InvalidCode, reason: string): ValidationResult => ({ ok: false, code, reason });

// `now` comes from the program, not from the user. A bad value is a bug, so it throws
// instead of silently passing the "start is in the future" check (start <= NaN is always false).
const assertValidNow = (now: number): void => {
  if (!Number.isFinite(now)) throw new TypeError('now must be a finite number of minutes since 00:00');
};

// Order of checks (the first failure wins):
// START_INVALID, DURATION_INVALID, START_NOT_FUTURE, DURATION_OUT_OF_RANGE, OUTSIDE_HOURS.
export const validateRequest = (
  start: number,
  end: number,
  now: number,
  hours: OpeningHours = {},
): ValidationResult => {
  assertValidNow(now);

  // Number.isInteger is false for NaN, Infinity, decimals and non-numbers.
  if (!Number.isInteger(start) || start < 0 || start >= MINUTES_PER_DAY)
    return invalid('START_INVALID', 'Enter a valid start time between 00:00 and 23:59, in whole minutes.');
  if (!Number.isInteger(end))
    return invalid('DURATION_INVALID', 'Enter a valid end time, in whole minutes.');

  if (start <= now)
    return invalid('START_NOT_FUTURE', `Start time must be after the current time (${formatTime(now)}). Choose a later time.`);

  const duration = end - start;
  if (duration <= 0)
    return invalid('DURATION_OUT_OF_RANGE', 'End time must be after the start time.');
  if (duration > MAX_DURATION_MINUTES)
    return invalid(
      'DURATION_OUT_OF_RANGE',
      `Duration must not exceed ${MAX_DURATION_MINUTES} minutes (requested ${duration} min). ` +
        `Shorten the booking or end by ${formatBoundary(latestAllowedEnd(start))}.`,
    );

  const openFrom = hours.openFrom ?? 0;
  const openTo = hours.openTo ?? MINUTES_PER_DAY;
  if (start < openFrom || end > openTo)
    return invalid(
      'OUTSIDE_HOURS',
      `This room can only be booked between ${formatBoundary(openFrom)} and ${formatBoundary(openTo)}.`,
    );

  return { ok: true };
};

// ---------- availability ----------

export type AvailabilityResult =
  | { status: 'available'; available: true; code: 'OK'; message: string }
  | { status: 'invalid'; available: false; code: InvalidCode; message: string; reason: string }
  | { status: 'blocked'; available: false; code: 'ROOM_BLOCKED'; message: string; reason?: string }
  | { status: 'conflict'; available: false; code: 'OVERLAP'; message: string; conflicts: Booking[] };

const MESSAGES = {
  OK: 'Available. This room is free for the requested time. You can book it.',
  ROOM_BLOCKED: 'Unavailable. This room is blocked and cannot be booked. Try another room.',
  OVERLAP: 'Unavailable. The room is already booked during part of this time. Try a different time or room.',
} as const;

// Order of checks: invalid input, then blocked room, then overlapping bookings.
// The function never changes `room` or its bookings.
export const checkAvailability = (
  room: OpeningHours & {
    blocked: boolean;
    blockReason?: string;
    bookings: readonly Booking[];
  },
  start: number,
  end: number,
  now: number,
): AvailabilityResult => {
  const validation = validateRequest(start, end, now, room);
  if (!validation.ok) {
    return {
      status: 'invalid',
      available: false,
      code: validation.code,
      message: validation.reason,
      reason: validation.reason,
    };
  }

  if (room.blocked) {
    return {
      status: 'blocked',
      available: false,
      code: 'ROOM_BLOCKED',
      message: MESSAGES.ROOM_BLOCKED,
      reason: room.blockReason,
    };
  }

  const conflicts = findConflicts(start, end, room.bookings);
  if (conflicts.length > 0) {
    return { status: 'conflict', available: false, code: 'OVERLAP', message: MESSAGES.OVERLAP, conflicts };
  }

  return { status: 'available', available: true, code: 'OK', message: MESSAGES.OK };
};