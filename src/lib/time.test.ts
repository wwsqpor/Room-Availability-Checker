import { describe, expect, test } from 'vitest';
import { checkAvailability, formatTime, validateRequest, type Booking } from './time';

type Room = Parameters<typeof checkAvailability>[0];
/** [test name, start, duration in minutes, expected code, room overrides] */
type Row = [name: string, start: number, duration: number, expected: string, over?: Partial<Room>];
/** [test name, start, end, expected code, room overrides] */
type EndRow = [name: string, start: number, end: number, expected: string, over?: Partial<Room>];

const NOW = 540; // 09:00
const t = (h: number, m = 0) => h * 60 + m;

const B1: Booking = { id: 'B1', start: t(10), end: t(11), student: 'Fictional A' };
const B2: Booking = { id: 'B2', start: t(13), end: t(14, 30), student: 'Fictional B' };
const room = (over: Partial<Room> = {}): Room => ({ blocked: false, bookings: [B1, B2], ...over });

const check = (r: Room, start: number, end: number) => checkAvailability(r, start, end, NOW);

/** One test per row: request `start`..`end` and expect the code (and, optionally, a non-empty message). */
const endTable = (rows: EndRow[], expectMessage = false) =>
  test.for<EndRow>(rows)('%s', ([, start, end, expected, over]) => {
    const r = check(room(over), start, end);
    expect(r.code).toBe(expected);
    if (expectMessage) expect(r.message).not.toBe('');
  });
/** Same, with rows given as a duration from `start`. */
const codeTable = (rows: Row[]) => endTable(rows.map(([n, start, dur, e, o]): EndRow => [n, start, start + dur, e, o]));

describe('AC1: start must be in the future', () => {
  codeTable([
    ['T01 future start', t(9, 30), 30, 'OK'],
    ['T02 start equals now', t(9), 30, 'START_NOT_FUTURE'],
    ['T03 one minute after now', t(9, 1), 30, 'OK'],
    ['T04 start in the past', t(8), 30, 'START_NOT_FUTURE'],
  ]);
});

describe('AC2: duration 1 to 120 minutes', () => {
  codeTable([
    ['T05 one minute', t(11), 1, 'OK'],
    ['T06 zero', t(11), 0, 'DURATION_OUT_OF_RANGE'],
    ['T07 negative', t(11), -15, 'DURATION_OUT_OF_RANGE'],
    ['T08 120 minutes', t(14, 30), 120, 'OK'],
    ['T09 121 minutes', t(14, 30), 121, 'DURATION_OUT_OF_RANGE'],
  ]);
});

describe('AC3: overlapping bookings', () => {
  codeTable([
    ['T10 inside B1', t(10, 30), 30, 'OVERLAP'],
    ['T11 overlaps start of B1', t(9, 45), 30, 'OVERLAP'],
    ['T12 overlaps end of B1', t(10, 45), 60, 'OVERLAP'],
    ['T13 encloses B1', t(9, 30), 120, 'OVERLAP'],
    ['T14 identical to B1', t(10), 60, 'OVERLAP'],
    ['T15 touches end of B1', t(11), 60, 'OK'],
    ['T16 ends when B2 begins', t(12), 60, 'OK'],
    ['T17 overlaps start of B2', t(12, 30), 60, 'OVERLAP'],
    ['T20 empty bookings list', t(10), 60, 'OK', { bookings: [] }],
  ]);

  test('returns the conflicting bookings, sorted by start', () => {
    const late: Booking = { id: 'L', start: t(11, 30), end: t(12), student: 'Fictional C' };
    const r = check(room({ bookings: [late, B1] }), t(10, 30), t(12));
    expect(r.status === 'conflict' && r.conflicts.map((c) => c.id)).toEqual(['B1', 'L']);
  });
});

describe('AC4: blocked room', () => {
  codeTable([
    ['T21 free slot, blocked room', t(11), 60, 'ROOM_BLOCKED', { blocked: true }],
    ['T22 blocked takes priority over overlap', t(10, 30), 30, 'ROOM_BLOCKED', { blocked: true }],
  ]);

  test('keeps the block reason', () => {
    const r = check(room({ blocked: true, blockReason: 'Maintenance' }), t(11), t(12));
    expect(r.status === 'blocked' && r.reason).toBe('Maintenance');
  });
});

describe('AC5: clear decision, bookings unchanged', () => {
  test('T23 no mutation, repeatable, always a message', () => {
    const r = room();
    const before = JSON.stringify(r);
    const first = check(r, t(10, 30), t(11));
    const again = check(r, t(10, 30), t(11));
    expect(JSON.stringify(r)).toBe(before);
    expect(again).toEqual(first);
    expect(first.message.length).toBeGreaterThan(0);
  });

  test('changing a returned conflict does not change the stored booking', () => {
    const r = room();
    const res = check(r, t(10, 30), t(11));
    if (res.status === 'conflict') res.conflicts[0].start = 0;
    expect(r.bookings[0].start).toBe(t(10));
  });

  test('available is true only for OK', () => {
    expect(check(room(), t(11), t(12)).available).toBe(true);
    expect(check(room(), t(10), t(11)).available).toBe(false);
  });
});

describe('AC6: understandable feedback for invalid input', () => {
  endTable(
    [
      ['NaN start', NaN, t(10), 'START_INVALID'],
      ['decimal start', 600.5, 660, 'START_INVALID'],
      ['negative start', -5, 60, 'START_INVALID'],
      ['start at 24:00', 1440, 1500, 'START_INVALID'],
      ['string start', '10:00' as unknown as number, 660, 'START_INVALID'],
      ['NaN end', t(11), NaN, 'DURATION_INVALID'],
      ['decimal end', t(11), 700.5, 'DURATION_INVALID'],
    ],
    true,
  );

  endTable([
    ['T29 both invalid: start is reported first', NaN, NaN, 'START_INVALID'],
    ['T30 past start and bad duration: start is reported first', t(8), t(8), 'START_NOT_FUTURE'],
    ['T31 input errors come before blocked', t(8), t(9), 'START_NOT_FUTURE', { blocked: true }],
  ]);

  test('message names the current time', () =>
    expect(check(room(), t(8), t(9)).message).toContain('09:00'));
});

describe('opening hours', () => {
  const hours = { openFrom: t(8), openTo: t(20) };
  codeTable([
    ['before opening', t(7), 30, 'START_NOT_FUTURE', hours], // past, so reported first
    ['ends after closing', t(19, 30), 60, 'OUTSIDE_HOURS', hours],
    ['ends exactly at closing', t(19), 60, 'OK', hours],
    ['starts before opening, later than now', t(9, 30), 30, 'OUTSIDE_HOURS', { openFrom: t(10), openTo: t(20) }],
    ['end of day without opening hours', t(23), 120, 'OUTSIDE_HOURS'],
  ]);
});

describe('programmer errors', () => {
  test('a non-finite now throws instead of passing the future check', () =>
    expect(() => validateRequest(t(10), t(11), NaN)).toThrow(TypeError));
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