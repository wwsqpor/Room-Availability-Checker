import { formatTime } from '@/lib/time';
import type { Room } from '@/data/room';

interface TimelineProps {
  room: Room;
  candidateStart: number | null;
  candidateEnd: number | null;
  candidateOk: boolean;
}

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_HOUR = 60;

/** Minute offsets for every hour boundary: 0, 60, ..., 1440 */
const HOUR_MARKS = Array.from(
  { length: MINUTES_PER_DAY / MINUTES_PER_HOUR + 1 },
  (_, i) => i * MINUTES_PER_HOUR,
);

/** Inner delimiters only (excludes the 0:00 and 24:00 edges) */
const HOUR_DELIMITERS = HOUR_MARKS.slice(1, -1);

/** Every second hour gets a label */
const LABEL_MARKS = HOUR_MARKS.filter((_, i) => i % 2 === 0);

/** Of the labelled marks, show every 3rd on mobile; all of them from `sm` up */
const MOBILE_LABEL_STEP = 3;

const toPercent = (minutes: number) => `${(minutes / MINUTES_PER_DAY) * 100}%`;

interface LegendItemProps {
  colorClass: string;
  label: string;
}

function LegendItem({ colorClass, label }: LegendItemProps) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-2.5 w-2.5 rounded-sm ${colorClass}`} />
      {label}
    </span>
  );
}

export default function Timeline({
  room,
  candidateStart,
  candidateEnd,
  candidateOk,
}: TimelineProps) {
  const hasCandidate = candidateStart !== null && candidateEnd !== null;
  const candidateDuration = hasCandidate ? candidateEnd - candidateStart : 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {/* Header + legend */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          24-hour timeline
        </h2>
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <LegendItem colorClass="bg-slate-300" label="Available" />
          <LegendItem colorClass="bg-amber-400" label="Booked" />
          {room.blocked && <LegendItem colorClass="bg-rose-500" label="Blocked" />}
          {hasCandidate && (
            <LegendItem
              colorClass={candidateOk ? 'bg-emerald-500' : 'bg-rose-500'}
              label="Your request"
            />
          )}
        </div>
      </div>

      {/* Track */}
      <div className="relative h-14 w-full overflow-hidden rounded-lg bg-slate-100">
        {/* Hour delimiters */}
        {HOUR_DELIMITERS.map((m) => (
          <div
            key={`delim-${m}`}
            className="absolute top-0 z-0 h-full w-px bg-slate-300/70"
            style={{ left: toPercent(m) }}
            aria-hidden
          />
        ))}

        {room.blocked ? (
          /* Blocked overlay */
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-rose-500/70 text-xs font-semibold text-white">
            Room blocked — no bookings allowed
          </div>
        ) : (
          <>
            {/* Existing bookings */}
            {room.bookings.map(({ id, start, end }) => (
              <div
                key={id}
                className="absolute top-0 z-10 h-full bg-amber-400/85"
                style={{ left: toPercent(start), width: toPercent(end - start) }}
                title={`Booked ${formatTime(start)}–${formatTime(end)}`}
              />
            ))}

            {/* Candidate interval */}
            {hasCandidate && (
              <div
                className={`absolute top-0 z-20 flex h-full items-center justify-center border-x-2 text-[10px] font-bold text-white ${
                  candidateOk
                    ? 'border-emerald-600 bg-emerald-500/60'
                    : 'border-rose-600 bg-rose-500/50'
                }`}
                style={{
                  left: toPercent(candidateStart),
                  width: toPercent(candidateDuration),
                }}
              >
                {candidateDuration > 0 ? `${candidateDuration}m` : ''}
              </div>
            )}
          </>
        )}
      </div>

      {/* Hour labels — every 6h on mobile, every 2h on larger screens */}
      <div className="relative mt-1.5 h-5 w-full">
        {LABEL_MARKS.map((m, i) => (
          <div
            key={m}
            className={`absolute -translate-x-1/2 text-[10px] tabular-nums text-slate-400 ${
              i % MOBILE_LABEL_STEP === 0 ? '' : 'hidden sm:block'
            }`}
            style={{ left: toPercent(m) }}
          >
            {formatTime(m)}
          </div>
        ))}
      </div>
    </div>
  );
}
