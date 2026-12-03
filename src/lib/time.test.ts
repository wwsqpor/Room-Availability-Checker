import { describe, it, expect } from 'vitest';
import { validateRequest, checkAvailability } from './time';

describe('duration boundary (120 / 121 min)', () => {
  const now = 540;

  it('accepts exactly 120 minutes', () => {
    expect(validateRequest(600, 720, now)).toEqual({ ok: true });
  });

  it('rejects 121 minutes with an actionable message', () => {
    const r = validateRequest(600, 721, now);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe('DURATION_OUT_OF_RANGE');
      expect(r.reason).toContain('121');
      expect(r.reason).toContain('12:00');
    }
  });

  it('caps the suggested end at 24:00 for late starts', () => {
    const r = validateRequest(1380, 1501, now);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('24:00');
  });

  it('is reported as invalid by checkAvailability without touching the room', () => {
    const room = { blocked: false, bookings: [{ id: 'b1', start: 900, end: 960, student: 'A' }] };
    const before = JSON.stringify(room);
    const res = checkAvailability(room, 600, 721, now);
    expect(res.status).toBe('invalid');
    expect(res.available).toBe(false);
    expect(JSON.stringify(room)).toBe(before);
  });
});