import { describe, expect, test } from 'vitest';
import { checkAvailability, formatTime, validateRequest, type Booking } from './time';

const NOW = 540; // 09:00
const t = (h: number, m = 0) => h * 60 + m;

const B1: Booking = { id: 'B1', start: t(10), end: t(11), student: 'Fictional A' };
const B2: Booking = { id: 'B2', start: t(13), end: t(14, 30), student: 'Fictional B' };
const room = (over: Partial<Parameters<typeof checkAvailability>[0]> = {}) => ({
  blocked: false,
  bookings: [B1, B2],
  ...over,
});

const code = (start: number, duration: number, r = room()) =>
  checkAvailability(r, start, start + duration, NOW).code;

describe('AC1: start must be in the future', () => {
  test.each([
    ['T01 future start', t(9, 30), 30, 'OK'],
    ['T02 start equals now', t(9), 30, 'START_NOT_FUTURE'],
    ['T03 one minute after now', t(9, 1), 30, 'OK'],
    ['T04 start in the past', t(8), 30, 'START_NOT_FUTURE'],
  ])('%s', (_n, start, dur, expected) => expect(code(start, dur)).toBe(expected));
});

describe('AC2: duration 1 to 120 minutes', () => {
  test.each([
    ['T05 one minute', t(11), 1, 'OK'],
    ['T06 zero', t(11), 0, 'DURATION_OUT_OF_RANGE'],
    ['T07 negative', t(11), -15, 'DURATION_OUT_OF_RANGE'],
    ['T08 120 minutes', t(14, 30), 120, 'OK'],
    ['T09 121 minutes', t(14, 30), 121, 'DURATION_OUT_OF_RANGE'],
  ])('%s', (_n, start, dur, expected) => expect(code(start, dur)).toBe(expected));
});

describe('AC3: overlapping bookings', () => {
  test.each([
    ['T10 inside B1', t(10, 30), 30, 'OVERLAP'],
    ['T11 overlaps start of B1', t(9, 45), 30, 'OVERLAP'],
    ['T12 overlaps end of B1', t(10, 45), 60, 'OVERLAP'],
    ['T13 encloses B1', t(9, 30), 120, 'OVERLAP'],
    ['T14 identical to B1', t(10), 60, 'OVERLAP'],
    ['T15 touches end of B1', t(11), 60, 'OK'],
    ['T16 ends when B2 begins', t(12), 60, 'OK'],
    ['T17 overlaps start of B2', t(12, 30), 60, 'OVERLAP'],
  ])('%s', (_n, start, dur, expected) => expect(code(start, dur)).toBe(expected));

  test('T20 empty bookings list', () => expect(code(t(10), 60, room({ bookings: [] }))).toBe('OK'));

  test('returns the conflicting bookings, sorted by start', () => {
    const late: Booking = { id: 'L', start: t(11, 30), end: t(12), student: 'Fictional C' };
    const r = checkAvailability(room({ bookings: [late, B1] }), t(10, 30), t(12), NOW);
    expect(r.status === 'conflict' && r.conflicts.map((c) => c.id)).toEqual(['B1', 'L']);
  });
});

describe('AC4: blocked room', () => {
  test('T21 free slot, blocked room', () =>
    expect(code(t(11), 60, room({ blocked: true }))).toBe('ROOM_BLOCKED'));
  test('T22 blocked takes priority over overlap', () =>
    expect(code(t(10, 30), 30, room({ blocked: true }))).toBe('ROOM_BLOCKED'));
  test('keeps the block reason', () => {
    const r = checkAvailability(room({ blocked: true, blockReason: 'Maintenance' }), t(11), t(12), NOW);
    expect(r.status === 'blocked' && r.reason).toBe('Maintenance');
  });
});

describe('AC5: clear decision, bookings unchanged', () => {
  test('T23 no mutation, repeatable, always a message', () => {
    const r = room();
    const before = JSON.stringify(r);
    const first = checkAvailability(r, t(10, 30), t(11), NOW);
    const again = checkAvailability(r, t(10, 30), t(11), NOW);
    expect(JSON.stringify(r)).toBe(before);
    expect(again).toEqual(first);
    expect(first.message.length).toBeGreaterThan(0);
  });

  test('changing a returned conflict does not change the stored booking', () => {
    const r = room();
    const res = checkAvailability(r, t(10, 30), t(11), NOW);
    if (res.status === 'conflict') res.conflicts[0].start = 0;
    expect(r.bookings[0].start).toBe(t(10));
  });

  test('available is true only for OK', () => {
    expect(checkAvailability(room(), t(11), t(12), NOW).available).toBe(true);
    expect(checkAvailability(room(), t(10), t(11), NOW).available).toBe(false);
  });
});

describe('AC6: understandable feedback for invalid input', () => {
  test.each([
    ['NaN start', NaN, t(10), 'START_INVALID'],
    ['decimal start', 600.5, 660, 'START_INVALID'],
    ['negative start', -5, 60, 'START_INVALID'],
    ['start at 24:00', 1440, 1500, 'START_INVALID'],
    ['string start', '10:00' as unknown as number, 660, 'START_INVALID'],
    ['NaN end', t(11), NaN, 'DURATION_INVALID'],
    ['decimal end', t(11), 700.5, 'DURATION_INVALID'],
  ])('%s', (_n, start, end, expected) => {
    const r = checkAvailability(room(), start, end, NOW);
    expect(r.code).toBe(expected);
    expect(r.message).not.toBe('');
  });

  test('T29 both invalid: start is reported first', () =>
    expect(checkAvailability(room(), NaN, NaN, NOW).code).toBe('START_INVALID'));
  test('T30 past start and bad duration: start is reported first', () =>
    expect(checkAvailability(room(), t(8), t(8), NOW).code).toBe('START_NOT_FUTURE'));
  test('T31 input errors come before blocked', () =>
    expect(checkAvailability(room({ blocked: true }), t(8), t(9), NOW).code).toBe('START_NOT_FUTURE'));

  test('message names the current time', () =>
    expect(checkAvailability(room(), t(8), t(9), NOW).message).toContain('09:00'));
});

describe('opening hours', () => {
  const hours = { openFrom: t(8), openTo: t(20) };
  test('before opening', () => expect(code(t(7), 30, room(hours))).toBe('START_NOT_FUTURE')); // past, so reported first
  test('ends after closing', () => expect(code(t(19, 30), 60, room(hours))).toBe('OUTSIDE_HOURS'));
  test('ends exactly at closing', () => expect(code(t(19), 60, room(hours))).toBe('OK'));
  test('starts before opening, later than now', () =>
    expect(code(t(9, 30), 30, room({ openFrom: t(10), openTo: t(20) }))).toBe('OUTSIDE_HOURS'));
  test('end of day without opening hours', () => expect(code(t(23), 120, room())).toBe('OUTSIDE_HOURS'));
});

describe('programmer errors', () => {
  test('a non-finite now throws instead of passing the future check', () => {
    expect(() => validateRequest(t(10), t(11), NaN)).toThrow(TypeError);
  });
});

describe('formatTime', () => {
  test.each([
    [0, '00:00'],
    [540, '09:00'],
    [1439, '23:59'],
    [1440, '00:00'],
    [-60, '23:00'],
    [NaN, '--:--'],
  ])('%s -> %s', (m, s) => expect(formatTime(m)).toBe(s));
});