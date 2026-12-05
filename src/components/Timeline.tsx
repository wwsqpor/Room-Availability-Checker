import { formatTime } from '@/lib/time';
import type { Room } from '@/data/room';

interface TimelineProps {
  room: Room;
  candidateStart: number | null;
  candidateEnd: number | null;
  candidateOk: boolean;
}

const DAY = 1440; // minutes
const HOURS = Array.from({ length: 25 }, (_, i) => i * 60); // 0..1440
const DELIMITERS = HOURS.slice(1, -1); // inner hour lines only, no edges
// A label every 2h; only every 6h is shown on mobile.
const LABELS = HOURS.filter((_, i) => i % 2 === 0).map((m, i) => ({ m, onMobile: i % 3 === 0 }));

const CANDIDATE_TONE = {
  ok: { swatch: 'bg-emerald-500', box: 'border-emerald-600 bg-emerald-500/60' },
  bad: { swatch: 'bg-rose-500', box: 'border-rose-600 bg-rose-500/50' },
};

const pct = (m: number) => `${(m / DAY) * 100}%`;
/** Positions an element over the [start, end) interval of the track. */
const interval = (start: number, end: number) => ({ left: pct(start), width: pct(end - start) });

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-2.5 w-2.5 rounded-sm ${color}`} />
      {` ${label}`}
    </span>
  );
}

export default function Timeline({ room, candidateStart, candidateEnd, candidateOk }: TimelineProps) {
  const candidate =
    candidateStart !== null && candidateEnd !== null
      ? { start: candidateStart, end: candidateEnd, minutes: candidateEnd - candidateStart }
      : null;
  const tone = candidateOk ? CANDIDATE_TONE.ok : CANDIDATE_TONE.bad;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">24-hour timeline</h2>
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <LegendItem color="bg-slate-300" label="Available" />
          <LegendItem color="bg-amber-400" label="Booked" />
          {room.blocked && <LegendItem color="bg-rose-500" label="Blocked" />}
          {candidate && <LegendItem color={tone.swatch} label="Your request" />}
        </div>
      </div>

      {/* Track */}
      <div className="relative h-14 w-full overflow-hidden rounded-lg bg-slate-100">
        {DELIMITERS.map((m) => (
          <div
            key={`delim-${m}`}
            className="absolute top-0 z-0 h-full w-px bg-slate-300/70"
            style={{ left: pct(m) }}
            aria-hidden
          />
        ))}

        {room.blocked ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-rose-500/70 text-xs font-semibold text-white">
            Room blocked — no bookings allowed
          </div>
        ) : (
          <>
            {room.bookings.map((b) => (
              <div
                key={b.id}
                className="absolute top-0 z-10 h-full bg-amber-400/85"
                style={interval(b.start, b.end)}
                title={`Booked ${formatTime(b.start)}–${formatTime(b.end)}`}
              />
            ))}

            {candidate && (
              <div
                className={`absolute top-0 z-20 flex h-full items-center justify-center border-x-2 text-[10px] font-bold text-white ${tone.box}`}
                style={interval(candidate.start, candidate.end)}
              >
                {candidate.minutes <= 0 ? '' : `${candidate.minutes}m`}
              </div>
            )}
          </>
        )}
      </div>

      {/* Hour labels */}
      <div className="relative mt-1.5 h-5 w-full">
        {LABELS.map(({ m, onMobile }) => (
          <div
            key={m}
            className={`absolute -translate-x-1/2 text-[10px] tabular-nums text-slate-400 ${onMobile ? '' : 'hidden sm:block'}`}
            style={{ left: pct(m) }}
          >
            {formatTime(m)}
          </div>
        ))}
      </div>
    </div>
  );
}