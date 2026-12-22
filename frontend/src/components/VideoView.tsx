import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Captions, ChevronDown, ExternalLink, ListVideo, MessageSquareText, Sparkles } from "lucide-react";
import { ApiError, transcribe, type AppConfig, type ChatMessage, type Segment, type VideoData } from "../lib/api";
import type { HistoryEntry, Settings } from "../lib/storage";
import { fmtDuration } from "../lib/format";
import { PlayerProvider, useYouTubePlayer } from "../lib/player";
import { ChatPanel } from "./ChatPanel";
import { SummaryPanel } from "./SummaryPanel";
import { TranscriptPanel } from "./TranscriptPanel";
import { TranscribingCard } from "./TranscribingCard";
import { useMediaQuery } from "./ui";

type Tab = "summary" | "chat" | "transcript";

type Props = {
  video: VideoData;
  config: AppConfig;
  settings: Settings;
  entry?: HistoryEntry;
  onSaveSummary: (style: string, text: string) => void;
  onSaveChat: (messages: ChatMessage[]) => void;
  onSaveTranscript: (segments: Segment[]) => void;
};

type TranscriptState = { status: "ready" | "running" | "error"; error?: string };

export function VideoView({ video: initialVideo, config, settings, entry, onSaveSummary, onSaveChat, onSaveTranscript }: Props) {
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [tab, setTab] = useState<Tab>("summary");
  const [expanded, setExpanded] = useState(false);
  const { hostRef, seek, currentTime, playing } = useYouTubePlayer(initialVideo.video_id);

  // Videos without usable captions get a transcript from Gemini watching the video.
  const [segments, setSegments] = useState<Segment[]>(initialVideo.segments);
  const [tState, setTState] = useState<TranscriptState>({
    status: initialVideo.segments.length ? "ready" : "running",
  });
  const tCtrl = useRef<AbortController | null>(null);

  const runTranscription = useCallback(async () => {
    tCtrl.current?.abort();
    const ctrl = new AbortController();
    tCtrl.current = ctrl;
    setTState({ status: "running" });
    setSegments([]);
    try {
      const segs = await transcribe(initialVideo.video_id, { signal: ctrl.signal, onSegments: setSegments });
      if (!segs.length) throw new ApiError("Gemini couldn't produce a transcript for this video.");
      setSegments(segs);
      setTState({ status: "ready" });
      onSaveTranscript(segs);
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setTState({ status: "error", error: e instanceof ApiError ? e.message : "Transcription failed." });
    }
  }, [initialVideo.video_id, onSaveTranscript]);

  useEffect(() => {
    if (!initialVideo.segments.length) runTranscription();
    return () => tCtrl.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVideo.video_id]);

  const ready = tState.status === "ready";
  const video = useMemo<VideoData>(() => {
    const last = segments[segments.length - 1];
    const duration = initialVideo.duration || (last ? last.start + last.duration : 0);
    return { ...initialVideo, segments, duration };
  }, [initialVideo, segments]);

  useEffect(() => {
    if (isDesktop && tab === "transcript") setTab("summary");
  }, [isDesktop, tab]);

  const tabs: { id: Tab; label: string; icon: typeof Sparkles }[] = [
    { id: "summary", label: "Summary", icon: Sparkles },
    { id: "chat", label: "Chat", icon: MessageSquareText },
    ...(isDesktop ? [] : [{ id: "transcript" as Tab, label: "Transcript", icon: ListVideo }]),
  ];

  const info = (
    <div className="px-4 py-3 lg:px-1 lg:py-0">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-start gap-2 text-left lg:pointer-events-none"
        aria-expanded={expanded}
      >
        <h1
          className={`flex-1 text-[15px] leading-snug font-semibold tracking-tight lg:text-xl ${expanded ? "" : "line-clamp-1 lg:line-clamp-2"}`}
        >
          {video.title}
        </h1>
        <ChevronDown className={`mt-0.5 size-4 shrink-0 text-zinc-400 transition lg:hidden ${expanded ? "rotate-180" : ""}`} />
      </button>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 lg:mt-2 lg:text-sm dark:text-zinc-400">
        {[
          video.author && <span className="font-medium text-zinc-700 dark:text-zinc-300">{video.author}</span>,
          video.duration > 0 && <span>{fmtDuration(video.duration)}</span>,
          <span className="inline-flex items-center gap-1">
            <Captions className="size-3.5" />
            {video.language || "Captions"}
          </span>,
        ]
          .filter(Boolean)
          .map((item, i) => (
            <span key={i} className="inline-flex items-center gap-2">
              {i > 0 && <span aria-hidden>·</span>}
              {item}
            </span>
          ))}
        <a
          href={`https://www.youtube.com/watch?v=${video.video_id}`}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex items-center gap-1 font-medium text-zinc-600 hover:text-brand-500 dark:text-zinc-300"
        >
          YouTube <ExternalLink className="size-3.5" />
        </a>
      </div>
    </div>
  );

  return (
    <PlayerProvider value={{ seek, currentTime, playing }}>
      <div className="flex min-h-0 flex-1 flex-col lg:mx-auto lg:grid lg:w-full lg:max-w-[1600px] lg:grid-cols-[minmax(0,1fr)_minmax(400px,500px)] lg:gap-6 lg:px-6 lg:pt-2 lg:pb-6 xl:grid-cols-[minmax(0,1fr)_540px]">
        {/* Left: player, info, and (desktop) transcript */}
        <div className="shrink-0 lg:flex lg:min-h-0 lg:flex-col lg:gap-4">
          <div id="player" className="bg-black lg:overflow-hidden lg:rounded-2xl lg:shadow-xl lg:shadow-black/10">
            <div ref={hostRef} className="mx-auto aspect-video max-h-[42dvh] w-full lg:max-h-none [&_iframe]:size-full" />
          </div>
          {info}
          {isDesktop && (
            <div className="min-h-[220px] flex-1 overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200 dark:bg-ink-900 dark:ring-ink-700">
              <TranscriptPanel video={video} transcribing={tState.status === "running"} />
            </div>
          )}
        </div>

        {/* Right / below: tabs */}
        <div className="flex min-h-0 flex-1 flex-col border-t border-zinc-200 lg:overflow-hidden lg:rounded-2xl lg:border-0 lg:bg-white lg:ring-1 lg:ring-zinc-200 dark:border-ink-700 lg:dark:bg-ink-900 lg:dark:ring-ink-700">
          <div role="tablist" className="flex shrink-0 gap-1 px-4 pt-3">
            <div className="grid w-full auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-zinc-200/60 p-1 dark:bg-ink-850">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`flex h-9 items-center justify-center gap-1.5 rounded-xl text-sm font-medium transition ${tab === t.id ? "bg-white text-zinc-900 shadow-sm dark:bg-ink-700 dark:text-white" : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"}`}
                >
                  <t.icon className="size-4" />
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <div className="relative min-h-0 flex-1">
            {/* Panels stay mounted so streams keep running while you switch tabs. */}
            {!ready && tab !== "transcript" && (
              <TranscribingCard
                note={initialVideo.transcript_note}
                progress={segments[segments.length - 1]?.start ?? 0}
                error={tState.error}
                onRetry={runTranscription}
              />
            )}
            <div className={`h-full ${ready && tab === "summary" ? "" : "hidden"}`}>
              {ready && <SummaryPanel
                video={video}
                styles={config.styles}
                settings={settings}
                cached={entry?.summaries ?? {}}
                onSave={onSaveSummary}
              />}
            </div>
            <div className={`h-full ${ready && tab === "chat" ? "" : "hidden"}`}>
              {ready && <ChatPanel video={video} settings={settings} initial={entry?.chat ?? []} onSave={onSaveChat} />}
            </div>
            {!isDesktop && (
              <div className={`h-full ${tab === "transcript" ? "" : "hidden"}`}>
                <TranscriptPanel video={video} transcribing={tState.status === "running"} />
              </div>
            )}
          </div>
        </div>
      </div>
    </PlayerProvider>
  );
}
