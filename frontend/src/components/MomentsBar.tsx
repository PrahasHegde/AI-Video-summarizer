import { useRef, useState, type PointerEvent } from "react";
import { fmtTime, type Moment } from "../lib/format";
import { usePlayer } from "../lib/player";

/**
 * Video progress track with a marker for every moment the summary cites.
 * Tap/click anywhere to seek; markers show what happens there.
 */
export function MomentsBar({ moments }: { moments: Moment[] }) {
  const { currentTime, duration, seek } = usePlayer();
  const trackRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const [active, setActive] = useState<Moment | null>(null);

  if (!duration) return <div className="h-12 lg:h-11" aria-hidden />;

  const pct = (t: number) => `${Math.min(100, Math.max(0, (t / duration) * 100))}%`;
  const timeAt = (clientX: number) => {
    const r = trackRef.current!.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - r.left, 0), r.width);
    return { x, t: (x / r.width) * duration };
  };

  const onMove = (e: PointerEvent) => e.pointerType === "mouse" && setHover(timeAt(e.clientX));
  const onClick = (e: PointerEvent) => seek(timeAt(e.clientX).t);

  // The moment you're currently in (last one that has started).
  let current: Moment | undefined;
  for (const m of moments) if (m.t <= currentTime + 0.5) current = m;
  const shown = active ?? current;

  return (
    <div className="px-5 pt-3 pb-1 lg:px-1 lg:pt-4">
      <div className="flex items-center gap-3">
        <div
          ref={trackRef}
          role="slider"
          aria-label="Seek video"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${fmtTime(currentTime)} of ${fmtTime(duration)}`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") seek(currentTime + 5);
            if (e.key === "ArrowLeft") seek(currentTime - 5);
          }}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onPointerUp={onClick}
          className="group relative flex h-7 flex-1 cursor-pointer touch-none items-center"
        >
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 transition-[height] group-hover:h-2 dark:bg-ink-700">
            {hover && <div className="absolute inset-y-0 left-0 bg-zinc-300 dark:bg-ink-600" style={{ width: hover.x }} />}
            <div className="brand-gradient absolute inset-y-0 left-0 rounded-full" style={{ width: pct(currentTime) }} />
          </div>
          {moments.map((m) => (
            <button
              key={m.t}
              type="button"
              aria-label={`Jump to ${fmtTime(m.t)}${m.label ? `: ${m.label}` : ""}`}
              onPointerUp={(e) => {
                e.stopPropagation();
                seek(m.t);
              }}
              onPointerEnter={() => setActive(m)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(m)}
              onBlur={() => setActive(null)}
              className="group/dot absolute top-1/2 z-10 flex size-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
              style={{ left: pct(m.t) }}
            >
              <span
                className={`block h-2.5 w-1 rounded-full transition-transform group-hover/dot:scale-y-150 ${m.t <= currentTime ? "bg-white shadow-[0_0_0_1px_rgba(229,38,79,.6)]" : "bg-zinc-500 dark:bg-zinc-400"}`}
              />
            </button>
          ))}
          {hover && !active && (
            <span
              className="pointer-events-none absolute -top-6 -translate-x-1/2 rounded-md bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-white dark:bg-white dark:text-zinc-900"
              style={{ left: hover.x }}
            >
              {fmtTime(hover.t)}
            </span>
          )}
        </div>
        <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
          {fmtTime(currentTime)} / {fmtTime(duration)}
        </span>
      </div>
      <p className={`truncate text-xs text-zinc-500 dark:text-zinc-400 ${moments.length ? "h-5" : "h-1"}`} aria-live="polite">
        {shown ? (
          <>
            <span className="font-mono font-semibold text-brand-600 dark:text-brand-400">{fmtTime(shown.t)}</span>
            {shown.label && <span> · {shown.label}</span>}
          </>
        ) : moments.length ? (
          `${moments.length} key moments · tap a dot to jump`
        ) : null}
      </p>
    </div>
  );
}
