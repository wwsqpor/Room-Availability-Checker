import { formatTime } from './time';

export interface ConflictWindow {
  start: number;
  end: number;
}

export interface AvailabilityDecision {
  status: 'available' | 'conflict' | 'blocked' | 'invalid';
  reasonCodes: string[];
  conflictWindow?: ConflictWindow | null;
  nextAvailableSlots?: number[];
}

export interface Explanation {
  explanation: string;
  source: 'mock';
}

const REASON_TEXT: Record<string, string> = {
  room_blocked: 'the room is currently blocked',
  end_before_start: 'the end time is not after the start time',
  duration_over_limit: 'the slot is longer than 120 minutes',
  past_start: 'the start time is not after the current time',
  out_of_range: 'the times are outside the 00:00-24:00 range',
  overlap_existing_booking: 'it overlaps an existing booking',
};

// Mock explainer: builds a short, display-only sentence from the checker's
// decision. It must never influence the availability status itself.
export const explain = (decision: AvailabilityDecision): Explanation => {
  if (decision.status === 'available') {
    const slots = decision.nextAvailableSlots?.length
      ? ` Other free 30-minute slots start at ${decision.nextAvailableSlots.map(formatTime).join(', ')}.`
      : '';
    return { explanation: `This slot is free to use.${slots}`, source: 'mock' };
  }

  if (decision.status === 'conflict') {
    const w = decision.conflictWindow;
    const window = w ? ` from ${formatTime(w.start)} to ${formatTime(w.end)}` : '';
    const next = decision.nextAvailableSlots?.length
      ? ` The next free 30-minute slot starts at ${formatTime(decision.nextAvailableSlots[0])}.`
      : '';
    return {
      explanation: `This slot is unavailable because it overlaps an existing booking${window}.${next}`,
      source: 'mock',
    };
  }

  if (decision.status === 'blocked') {
    return {
      explanation: `This slot is unavailable because ${REASON_TEXT.room_blocked}. No requests are accepted while the room is blocked.`,
      source: 'mock',
    };
  }

  const codes = decision.reasonCodes.length
    ? decision.reasonCodes.map((c) => REASON_TEXT[c] ?? 'the request is invalid').join(' and ')
    : 'the request is invalid';
  return {
    explanation: `This request cannot be checked because ${codes}. Adjust the times and try again.`,
    source: 'mock',
  };
};
