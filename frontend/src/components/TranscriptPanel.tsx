import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, LocateFixed, Search, X } from "lucide-react";
import type { VideoData } from "../lib/api";
import { downloadFile, fmtTime, slugify } from "../lib/format";
import { usePlayer } from "../lib/player";
import { IconButton, useCopy } from "./ui";

type Block = { start: number; text: string };

function toBlocks(video: VideoData, seconds = 20): Block[] {
  const out: Block[] = [];
  for (const s of video.segments) {
    const cur = out[out.length - 1];
    if (cur && s.start - cur.start < seconds) cur.text += " " + s.text;
    else out.push({ start: s.start, text: s.text });
  }
  return out;
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escapeRe(query)})`, "ig"));
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <mark key={i} className="rounded bg-amber-200 px-0.5 text-inherit dark:bg-amber-400/30">
            {p}
          </mark>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

export function TranscriptPanel({ video, transcribing = false }: { video: VideoData; transcribing?: boolean }) {
  const { seek, currentTime, playing } = usePlayer();
  const [query, setQuery] = useState("");
  const [follow, setFollow] = useState(true);
  const blocks = useMemo(() => toBlocks(video), [video]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const copy = useCopy();

  const q = query.trim();
  const visible = useMemo(
    () => (q ? blocks.filter((b) => b.text.toLowerCase().includes(q.toLowerCase())) : blocks),
    [blocks, q],
  );

  let activeIdx = -1;
  for (let i = 0; i < blocks.length && blocks[i].start <= currentTime + 0.25; i++) activeIdx = i;
  const activeStart = blocks[activeIdx]?.start;

  // Follow the playhead (scroll only this panel, never the page).
  useEffect(() => {
    if (!follow || !playing || q) return;
    const el = activeRef.current;
    const box = scrollRef.current;
    if (!el || !box || box.offsetParent === null) return;
    const top = el.offsetTop - box.clientHeight / 3;
    box.scrollTo({ top, behavior: "smooth" });
  }, [activeStart, follow, playing, q]);

  const plain = () => blocks.map((b) => `[${fmtTime(b.start)}] ${b.text}`).join("\n\n");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-1.5 px-5 pt-4 pb-3 sm:px-6 lg:pt-5">
        <label className="mr-1 flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white px-4 ring-1 ring-zinc-200 focus-within:ring-2 focus-within:ring-brand-500/60 dark:bg-ink-850 dark:ring-ink-700">
          <Search className="size-4 shrink-0 text-zinc-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transcript"
            data-transcript-search
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-zinc-400 sm:text-sm"
          />
          {q && (
            <>
              <span className="shrink-0 text-xs text-zinc-500 tabular-nums">{visible.length}</span>
              <button aria-label="Clear search" onClick={() => setQuery("")} className="text-zinc-400 hover:text-zinc-600">
                <X className="size-4" />
              </button>
            </>
          )}
        </label>
        <IconButton label={follow ? "Following playback" : "Follow playback"} active={follow} onClick={() => setFollow((f) => !f)}>
          <LocateFixed className="size-[18px]" />
        </IconButton>
        <IconButton label="Copy transcript" onClick={() => copy(plain(), "Transcript copied")}>
          <Copy className="size-[18px]" />
        </IconButton>
        <IconButton
          label="Download transcript"
          onClick={() => downloadFile(`${slugify(video.title)}-transcript.txt`, `${video.title}\nhttps://youtu.be/${video.video_id}\n\n${plain()}`, "text/plain")}
        >
          <Download className="size-[18px]" />
        </IconButton>
      </div>

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto px-3 pb-10 sm:px-4">
        {transcribing && (
          <p className="mx-2 mb-3 flex items-center gap-2 rounded-xl bg-brand-500/10 px-4 py-2.5 text-xs font-medium text-brand-600 dark:text-brand-400">
            <span className="size-1.5 animate-pulse rounded-full bg-brand-500" />
            Gemini is transcribing this video. Lines appear as they're written.
          </p>
        )}
        {visible.length === 0 && q && <p className="px-2 py-10 text-center text-sm text-zinc-500">No matches for “{q}”.</p>}
        {visible.map((b, i) => {
          const active = b.start === activeStart;
          return (
            <button
              key={i}
              ref={active ? activeRef : undefined}
              onClick={() => seek(b.start)}
              className={`flex w-full gap-4 rounded-2xl px-3 py-3 text-left transition ${active ? "bg-brand-500/10" : "hover:bg-zinc-100 dark:hover:bg-white/5"}`}
            >
              <span
                className={`mt-0.5 w-12 shrink-0 font-mono text-xs font-semibold tabular-nums ${active ? "text-brand-600 dark:text-brand-400" : "text-zinc-400"}`}
              >
                {fmtTime(b.start)}
              </span>
              <span className={`text-[15px] leading-relaxed ${active ? "text-zinc-900 dark:text-white" : "text-zinc-700 dark:text-zinc-300"}`}>
                <Highlight text={b.text} query={q} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
