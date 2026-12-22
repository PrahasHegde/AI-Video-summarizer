import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Captions,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Keyboard,
  ListVideo,
  MessageSquareText,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
} from "lucide-react";
import { ApiError, transcribe, type AppConfig, type ChatMessage, type Segment, type VideoData } from "../lib/api";
import type { HistoryEntry, Settings } from "../lib/storage";
import { extractMoments, fmtDuration, fmtTime, isTypingTarget } from "../lib/format";
import { PlayerProvider, useYouTubePlayer } from "../lib/player";
import { ChatPanel } from "./ChatPanel";
import { MomentsBar } from "./MomentsBar";
import { ShortcutsSheet } from "./ShortcutsSheet";
import { SummaryPanel } from "./SummaryPanel";
import { TranscriptPanel } from "./TranscriptPanel";
import { TranscribingCard } from "./TranscribingCard";
import { IconButton, useMediaQuery, useToast } from "./ui";

type Tab = "summary" | "chat" | "transcript";

type Props = {
  videoId: string;
  /** null while the transcript/metadata request is in flight. */
  data: VideoData | null;
  loadError: string | null;
  onRetryLoad: () => void;
  onBack: () => void;
  config: AppConfig;
  settings: Settings;
  entry?: HistoryEntry;
  onSaveSummary: (style: string, text: string) => void;
  onSaveChat: (messages: ChatMessage[]) => void;
  onSaveTranscript: (segments: Segment[]) => void;
};

type TranscriptState = { status: "waiting" | "ready" | "running" | "error"; error?: string };

const TABS: { id: Tab; label: string; icon: typeof Sparkles }[] = [
  { id: "summary", label: "Summary", icon: Sparkles },
  { id: "chat", label: "Chat", icon: MessageSquareText },
  { id: "transcript", label: "Transcript", icon: ListVideo },
];

export function VideoView(props: Props) {
  const { videoId, data, loadError, onRetryLoad, onBack, config, settings, entry } = props;
  const { onSaveSummary, onSaveChat, onSaveTranscript } = props;
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const toast = useToast();
  const player = useYouTubePlayer(videoId);
  const { hostRef, togglePlay, seekBy, playing, currentTime, duration } = player;

  const [tab, setTab] = useState<Tab>("summary");
  const [collapsed, setCollapsed] = useState(false);
  const [typing, setTyping] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [summaryText, setSummaryText] = useState("");

  /* ------------------------------------------------------------ transcript -- */

  const [segments, setSegments] = useState<Segment[]>([]);
  const [tState, setTState] = useState<TranscriptState>({ status: "waiting" });
  const tCtrl = useRef<AbortController | null>(null);

  const runTranscription = useCallback(async () => {
    tCtrl.current?.abort();
    const ctrl = new AbortController();
    tCtrl.current = ctrl;
    setTState({ status: "running" });
    setSegments([]);
    try {
      const segs = await transcribe(videoId, { signal: ctrl.signal, onSegments: setSegments });
      if (!segs.length) throw new ApiError("Gemini couldn't produce a transcript for this video.");
      setSegments(segs);
      setTState({ status: "ready" });
      onSaveTranscript(segs);
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setTState({ status: "error", error: e instanceof ApiError ? e.message : "Transcription failed." });
    }
  }, [videoId, onSaveTranscript]);

  useEffect(() => {
    if (!data) return;
    if (data.segments.length) {
      setSegments(data.segments);
      setTState({ status: "ready" });
    } else {
      runTranscription(); // no usable captions: Gemini watches the video
    }
    return () => tCtrl.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const ready = !!data && tState.status === "ready";
  const video = useMemo<VideoData | null>(() => {
    if (!data) return null;
    const last = segments[segments.length - 1];
    return { ...data, segments, duration: data.duration || duration || (last ? last.start + last.duration : 0) };
  }, [data, segments, duration]);

  const moments = useMemo(() => extractMoments(summaryText), [summaryText]);
  const title = data?.title ?? entry?.title ?? "";
  const author = data?.author ?? entry?.author ?? "";

  /* ---------------------------------------------------------------- layout -- */

  useEffect(() => {
    if (isDesktop && tab === "transcript") setTab("summary");
    if (isDesktop) setCollapsed(false);
  }, [isDesktop, tab]);

  const onChatFocus = useCallback(() => {
    if (isDesktop) return;
    setTyping(true);
    setCollapsed(true); // give the keyboard and messages the room
  }, [isDesktop]);
  // Small delay so a tap that blurs the input (e.g. on a suggestion) lands before the layout shifts.
  const onChatBlur = useCallback(() => setTimeout(() => setTyping(false), 150), []);

  /* ------------------------------------------------------------- shortcuts -- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "k") togglePlay();
      else if (key === "j") seekBy(-10);
      else if (key === "l") seekBy(10);
      else if (key === "1") setTab("summary");
      else if (key === "2") setTab("chat");
      else if (key === "3" && !isDesktop) setTab("transcript");
      else if (key === "?") setShortcutsOpen(true);
      else if (key === "/") {
        e.preventDefault();
        if (!isDesktop) setTab("transcript");
        requestAnimationFrame(() => document.querySelector<HTMLInputElement>("[data-transcript-search]")?.focus());
      } else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, seekBy, isDesktop]);

  const share = async () => {
    const url = `${location.origin}/?v=${videoId}`;
    try {
      if (navigator.share) await navigator.share({ title: title || "VidSum", url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Link copied");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast("Couldn't share", "error");
    }
  };

  /* ---------------------------------------------------------------- pieces -- */

  const thumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const showCollapsed = collapsed && !isDesktop;

  const meta = (
    <div className="flex min-w-0 flex-nowrap items-center gap-x-2.5 overflow-hidden text-[13px] whitespace-nowrap text-zinc-500 lg:flex-wrap lg:text-sm dark:text-zinc-400">
      {author ? (
        <span className="max-w-[60%] truncate font-medium lg:max-w-none text-zinc-700 dark:text-zinc-300">{author}</span>
      ) : !data ? (
        <span className="shimmer h-3.5 w-24 rounded bg-zinc-200 dark:bg-ink-800" />
      ) : null}
      {video && video.duration > 0 && (
        <>
          <span aria-hidden>·</span>
          <span>{fmtDuration(video.duration)}</span>
        </>
      )}
      {data && (
        <>
          <span aria-hidden className="hidden sm:inline">·</span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <Captions className="size-3.5" />
            {data.language || "Captions"}
          </span>
        </>
      )}
    </div>
  );

  const actions = (
    <div className="flex shrink-0 items-center gap-1 lg:gap-1.5">
      {!isDesktop && (
        <IconButton label={collapsed ? "Show video" : "Hide video"} onClick={() => setCollapsed((c) => !c)} className="size-9">
          {collapsed ? <ChevronDown className="size-[18px]" /> : <ChevronUp className="size-[18px]" />}
        </IconButton>
      )}
      <IconButton label="Share" onClick={share} className="size-9">
        <Share2 className="size-[18px]" />
      </IconButton>
      <a
        href={`https://www.youtube.com/watch?v=${videoId}`}
        target="_blank"
        rel="noreferrer"
        aria-label="Open on YouTube"
        title="Open on YouTube"
        className="inline-flex size-9 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-white/10"
      >
        <ExternalLink className="size-[18px]" />
      </a>
      {isDesktop && (
        <IconButton label="Keyboard shortcuts" onClick={() => setShortcutsOpen(true)} className="size-9">
          <Keyboard className="size-[18px]" />
        </IconButton>
      )}
    </div>
  );

  const body = (() => {
    if (loadError)
      return (
        <div className="flex h-full flex-col items-center justify-center px-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
            <AlertCircle className="size-6" />
          </div>
          <h3 className="mt-3 font-semibold">Couldn't load this video</h3>
          <p className="mt-1 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">{loadError}</p>
          <div className="mt-5 flex gap-2">
            <button
              onClick={onRetryLoad}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-zinc-900 px-5 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900"
            >
              <RotateCcw className="size-4" /> Try again
            </button>
            <button
              onClick={onBack}
              className="inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-semibold ring-1 ring-zinc-300 dark:ring-ink-700"
            >
              <ArrowLeft className="size-4" /> Back
            </button>
          </div>
        </div>
      );
    if (!video)
      return (
        <div className="space-y-4 px-5 py-6 sm:px-6 lg:px-8" aria-label="Loading">
          <p className="flex items-center gap-2 text-sm text-zinc-500">
            <span className="size-2 animate-pulse rounded-full bg-brand-500" /> Fetching the transcript…
          </p>
          <div className="flex gap-2">
            {[96, 84, 88].map((w) => (
              <div key={w} className="shimmer h-9 rounded-full bg-zinc-200/70 dark:bg-ink-800" style={{ width: w }} />
            ))}
          </div>
          {[92, 80, 86, 64, 75, 50, 70].map((w, i) => (
            <div key={i} className="shimmer h-4 rounded-md bg-zinc-200/70 dark:bg-ink-800" style={{ width: `${w}%` }} />
          ))}
        </div>
      );
    return (
      <>
        {!ready && tab !== "transcript" && (
          <TranscribingCard
            note={video.transcript_note}
            progress={segments[segments.length - 1]?.start ?? 0}
            error={tState.error}
            onRetry={runTranscription}
          />
        )}
        {/* Panels stay mounted so streams keep running while you switch tabs. */}
        <div className={`h-full ${ready && tab === "summary" ? "" : "hidden"}`}>
          {ready && (
            <SummaryPanel
              video={video}
              styles={config.styles}
              settings={settings}
              cached={entry?.summaries ?? {}}
              onSave={onSaveSummary}
              onActiveText={setSummaryText}
            />
          )}
        </div>
        <div className={`h-full ${ready && tab === "chat" ? "" : "hidden"}`}>
          {ready && (
            <ChatPanel
              video={video}
              settings={settings}
              initial={entry?.chat ?? []}
              onSave={onSaveChat}
              onInputFocus={onChatFocus}
              onInputBlur={onChatBlur}
            />
          )}
        </div>
        {!isDesktop && (
          <div className={`h-full ${tab === "transcript" ? "" : "hidden"}`}>
            <TranscriptPanel video={video} transcribing={tState.status === "running"} />
          </div>
        )}
      </>
    );
  })();

  const visibleTabs = isDesktop ? TABS.filter((t) => t.id !== "transcript") : TABS;

  return (
    <PlayerProvider value={player}>
      <div className="flex min-h-0 flex-1 flex-col lg:mx-auto lg:grid lg:w-full lg:max-w-[1440px] lg:grid-cols-[minmax(0,1fr)_minmax(420px,480px)] lg:gap-8 lg:px-10 lg:pt-2 lg:pb-8 xl:grid-cols-[minmax(0,1fr)_560px] xl:gap-10">
        {/* ------------------------------------------------ left: player column */}
        <div className="shrink-0 lg:-mx-2 lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:px-2 lg:pb-2">
          {/* Collapsible player: animates height; the iframe keeps playing when hidden. */}
          <div
            className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${showCollapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]"}`}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="bg-black lg:overflow-hidden lg:rounded-3xl lg:shadow-2xl lg:shadow-black/15 lg:ring-1 lg:ring-black/5 dark:lg:ring-white/5">
                <div className="relative mx-auto aspect-video max-h-[40dvh] w-full lg:max-h-none">
                  <img src={thumb} alt="" className="absolute inset-0 size-full object-cover opacity-60" />
                  <div ref={hostRef} className="absolute inset-0 [&_iframe]:size-full" />
                </div>
              </div>
            </div>
          </div>

          {showCollapsed && (
            <div className="flex animate-fade-in items-center gap-3.5 border-b border-zinc-200 px-5 py-2.5 dark:border-ink-700">
              <button onClick={() => setCollapsed(false)} className="relative aspect-video w-[72px] shrink-0 overflow-hidden rounded-lg bg-black" aria-label="Show video">
                <img src={thumb} alt="" className="size-full object-cover" />
              </button>
              <button onClick={() => setCollapsed(false)} className="min-w-0 flex-1 text-left">
                <p className="truncate text-sm font-medium">{title || "Video"}</p>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
                  {fmtTime(currentTime)}
                  {duration ? ` / ${fmtTime(duration)}` : ""}
                </p>
              </button>
              <IconButton label={playing ? "Pause" : "Play"} onClick={togglePlay}>
                {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
              </IconButton>
              <IconButton label="Show video" onClick={() => setCollapsed(false)}>
                <ChevronDown className="size-5" />
              </IconButton>
            </div>
          )}

          {!showCollapsed && <MomentsBar moments={moments} />}

          {/* Title (desktop) + meta + actions */}
          <div className="flex items-center gap-3 border-b border-zinc-200 px-5 pt-1 pb-3 lg:mt-5 lg:block lg:border-0 lg:px-1 lg:pt-0 lg:pb-0 dark:border-ink-700">
            {isDesktop && (
              <h1 className="mb-3 line-clamp-2 text-2xl leading-tight font-semibold tracking-tight text-balance">
                {title || <span className="shimmer inline-block h-6 w-2/3 rounded bg-zinc-200 dark:bg-ink-800" />}
              </h1>
            )}
            <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
              {meta}
              {actions}
            </div>
          </div>

          {isDesktop && (
            <div className="mt-8 min-h-[280px] flex-1 overflow-hidden rounded-3xl bg-white shadow-sm shadow-zinc-900/[0.03] ring-1 ring-zinc-200/80 dark:bg-ink-900 dark:shadow-none dark:ring-ink-700">
              {video ? (
                <TranscriptPanel video={video} transcribing={tState.status === "running"} />
              ) : (
                <div className="space-y-4 p-6">
                  {[90, 70, 84, 60].map((w, i) => (
                    <div key={i} className="shimmer h-4 rounded bg-zinc-200/70 dark:bg-ink-800" style={{ width: `${w}%` }} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* -------------------------------------------- right: tabbed content */}
        <div className="flex min-h-0 flex-1 flex-col lg:overflow-hidden lg:rounded-3xl lg:bg-white lg:shadow-sm lg:shadow-zinc-900/[0.03] lg:ring-1 lg:ring-zinc-200/80 lg:dark:bg-ink-900 lg:dark:shadow-none lg:dark:ring-ink-700">
          {isDesktop && (
            <div role="tablist" className="shrink-0 px-6 pt-6 xl:px-8">
              <div className="grid w-full auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-zinc-100 p-1 ring-1 ring-zinc-200/60 dark:bg-ink-850 dark:ring-ink-700/60">
                {visibleTabs.map((t, i) => (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    title={`${t.label} (${i + 1})`}
                    className={`flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-medium transition ${tab === t.id ? "bg-white text-zinc-900 shadow-sm dark:bg-ink-700 dark:text-white" : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"}`}
                  >
                    <t.icon className="size-4" />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="relative min-h-0 flex-1">{body}</div>

          {!isDesktop && !typing && (
            <nav
              role="tablist"
              aria-label="Sections"
              className="shrink-0 border-t border-zinc-200 bg-white/90 pb-safe backdrop-blur-xl dark:border-ink-700 dark:bg-ink-900/90"
            >
              <div className="mx-auto grid max-w-md grid-cols-3">
                {visibleTabs.map((t) => {
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(t.id)}
                      className={`flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium transition active:scale-95 ${active ? "text-zinc-900 dark:text-white" : "text-zinc-500"}`}
                    >
                      <span
                        className={`flex h-8 w-16 items-center justify-center rounded-full transition-colors ${active ? "bg-brand-500/15 text-brand-600 dark:text-brand-400" : ""}`}
                      >
                        <t.icon className="size-5" />
                      </span>
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </nav>
          )}
        </div>
      </div>
      <ShortcutsSheet open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </PlayerProvider>
  );
}
