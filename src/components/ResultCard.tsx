import { useState } from 'react';
import { CheckCircle2, XCircle, Sparkles } from 'lucide-react';
import { formatTime, formatDuration, type AvailabilityResult } from '@/lib/time';
import { explain, type AvailabilityDecision } from '@/lib/explanationAdapter';
import type { Room } from '@/data/room';
import type { FormResult } from './BookingForm';

interface ResultCardProps {
  room: Room;
  request: FormResult;
  result: AvailabilityResult;
}

export default function ResultCard({ room, request, result }: ResultCardProps) {
  const { start, end } = request;
  const duration = end - start;
  const [explanation, setExplanation] = useState<string | null>(null);
  const [showFallback, setShowFallback] = useState(false);

  const handleExplain = () => {
    try {
      const decision = toDecision(result);
      const { explanation: text } = explain(decision);
      setExplanation(text);
      setShowFallback(false);
    } catch {
      // Display-only feature: on failure keep the availability result intact.
      setExplanation(null);
      setShowFallback(true);
    }
  };

  const tone = result.status === 'available' ? 'success' : 'error';
  const icon =
    tone === 'success' ? (
      <CheckCircle2 className="h-6 w-6 text-emerald-500" />
    ) : (
      <XCircle className="h-6 w-6 text-rose-500" />
    );

  const available = result.status === 'available';

  return (
    <Card tone={tone} icon={icon}>
      {available ? (
        <>
          <h3 className="text-lg font-bold text-emerald-700">Available</h3>
          <p className="mt-1 text-sm text-emerald-600">
            The slot {formatTime(start)} – {formatTime(end)} ({formatDuration(duration)}) is free and within the 120-minute limit.
          </p>
          <DetailRow label="Room" value={room.name} />
          <DetailRow label="Slot" value={`${formatTime(start)} – ${formatTime(end)}`} />
          <DetailRow label="Duration" value={formatDuration(duration)} />
        </>
      ) : (
        <UnavailableBody result={result} start={start} end={end} duration={duration} />
      )}

      <div className="mt-3">
        <button
          type="button"
          onClick={handleExplain}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition hover:border-sky-300 hover:text-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-200"
        >
          <Sparkles className="h-3.5 w-3.5 text-sky-500" />
          {explanation || showFallback ? 'Explain again' : 'Explain availability'}
        </button>
        {explanation && (
          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
            {explanation}
          </p>
        )}
        {showFallback && !explanation && (
          <p className="mt-2 text-xs text-slate-400">No explanation available</p>
        )}
      </div>

      <p className="mt-3 rounded-md bg-current/5 px-3 py-2 text-xs">
        Availability confirmed only — this does not create a booking.
      </p>
    </Card>
  );
}

function UnavailableBody({
  result,
  start,
  end,
  duration,
}: {
  result: Exclude<AvailabilityResult, { status: 'available' }>;
  start: number;
  end: number;
  duration: number;
}) {
  if (result.status === 'blocked') {
    return (
      <>
        <h3 className="text-lg font-bold text-rose-700">Unavailable — Room blocked</h3>
        <p className="mt-1 text-sm text-rose-600">
          {result.reason ?? 'This room is blocked and no booking requests are permitted at this time.'}
        </p>
        <DetailRow label="Requested" value={`${formatTime(start)} – ${formatTime(end)} (${formatDuration(duration)})`} />
      </>
    );
  }

  if (result.status === 'conflict') {
    const { conflicts } = result;
    return (
      <>
        <h3 className="text-lg font-bold text-rose-700">Unavailable — Time conflict</h3>
        <p className="mt-1 text-sm text-rose-600">
          The requested {formatDuration(duration)} slot overlaps with {conflicts.length === 1 ? 'an existing booking' : `${conflicts.length} existing bookings`}.
        </p>
        <DetailRow label="Requested" value={`${formatTime(start)} – ${formatTime(end)}`} />
        <div className="mt-3 space-y-1.5">
          {conflicts.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-md bg-rose-50 px-3 py-1.5 text-xs">
              <span className="font-medium text-rose-700">{formatTime(b.start)} – {formatTime(b.end)}</span>
              <span className="text-rose-500">{b.student}</span>
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      <h3 className="text-lg font-bold text-rose-700">Unavailable — Invalid request</h3>
      <p className="mt-1 text-sm text-rose-600">{result.reason}</p>
    </>
  );
}

function toDecision(result: AvailabilityResult): AvailabilityDecision {
  if (result.status === 'available') {
    return { status: 'available', reasonCodes: [] };
  }
  if (result.status === 'blocked') {
    return { status: 'blocked', reasonCodes: ['room_blocked'] };
  }
  if (result.status === 'conflict') {
    return {
      status: 'conflict',
      reasonCodes: ['overlap_existing_booking'],
      conflictWindow: {
        start: result.conflicts[0]?.start ?? 0,
        end: result.conflicts[0]?.end ?? 0,
      },
    };
  }
  return { status: 'invalid', reasonCodes: reasonCodesFromReason(result.reason) };
}

// Maps a checker message back to a reason code without touching the checker.
const REASON_MATCHERS: [RegExp, string][] = [
  [/strictly after the current time/, 'past_start'],
  [/strictly greater/, 'end_before_start'],
  [/120 minutes/, 'duration_over_limit'],
  [/at least 0|not exceed 1440|at most 1440/, 'out_of_range'],
  [/whole number/, 'out_of_range'],
];

function reasonCodesFromReason(reason: string): string[] {
  return REASON_MATCHERS.filter(([re]) => re.test(reason)).map(([, code]) => code);
}

function Card({ tone, icon, children }: { tone: 'success' | 'error'; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={`rounded-2xl border p-5 shadow-sm ${
      tone === 'success' ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/40'
    }`}>
      <div className="flex items-start gap-3">
        <div className="shrink-0">{icon}</div>
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-2 flex items-center justify-between border-b border-current/10 pb-1.5 text-sm last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-700">{value}</span>
    </div>
  );
}
