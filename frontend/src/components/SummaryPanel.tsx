import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpenText,
  Copy,
  Download,
  FileText,
  GraduationCap,
  Layers,
  ListChecks,
  RefreshCw,
  Share2,
  Sparkles,
  Square,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import { ApiError, streamText, videoPayload, type StyleInfo, type VideoData } from "../lib/api";
import type { Settings } from "../lib/storage";
import { downloadFile, readingTime, slugify } from "../lib/format";
import { Markdown } from "./Markdown";
import { IconButton, Pill, useCopy, useToast } from "./ui";

const ICONS: Record<string, LucideIcon> = {
  takeaways: Sparkles,
  chapters: Layers,
  detailed: FileText,
  eli5: Wand2,
  study: GraduationCap,
  actions: ListChecks,
};

const DESCRIPTIONS: Record<string, string> = {
  takeaways: "TL;DR and the key points, with timestamps.",
  chapters: "The video split into chapters you can jump between.",
  detailed: "A full article covering everything in the video.",
  eli5: "The big ideas in plain, simple language.",
  study: "Concepts, structured notes and a self-quiz.",
  actions: "Steps, tools and resources you can act on.",
};

type Props = {
  video: VideoData;
  styles: StyleInfo[];
  settings: Settings;
  cached: Record<string, string>;
  onSave: (style: string, text: string) => void;
  /** Reports the text currently on screen (drives the key-moments timeline). */
  onActiveText?: (text: string) => void;
};

export function SummaryPanel({ video, styles, settings, cached, onSave, onActiveText }: Props) {
  const [style, setStyle] = useState("takeaways");
  const [texts, setTexts] = useState<Record<string, string>>(cached);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const controllers = useRef<Record<string, AbortController>>({});
  const textsRef = useRef(texts);
  textsRef.current = texts;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const scrollRef = useRef<HTMLDivElement>(null);
  const copy = useCopy();
  const toast = useToast();

  const generate = useCallback(
    async (s: string) => {
      controllers.current[s]?.abort();
      const ctrl = new AbortController();
      controllers.current[s] = ctrl;
      setBusy((b) => ({ ...b, [s]: true }));
      setErrors((e) => ({ ...e, [s]: "" }));
      setTexts((t) => ({ ...t, [s]: "" }));
      try {
        const final = await streamText(
          "/api/summarize",
          { video: videoPayload(video), style: s, model: settings.model, language: settings.language },
          {
            signal: ctrl.signal,
            onText: (text) => setTexts((t) => ({ ...t, [s]: text })),
          },
        );
        if (final.trim()) onSave(s, final);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setErrors((er) => ({ ...er, [s]: e instanceof ApiError ? e.message : "Something went wrong." }));
      } finally {
        if (controllers.current[s] === ctrl) {
          delete controllers.current[s];
          setBusy((b) => ({ ...b, [s]: false }));
        }
      }
    },
    [video, settings.model, settings.language, onSave],
  );

  const stop = (s: string) => {
    controllers.current[s]?.abort();
    delete controllers.current[s];
    setBusy((b) => ({ ...b, [s]: false }));
    const partial = texts[s];
    if (partial?.trim()) onSave(s, partial);
  };

  // Kick off the default summary automatically the first time a video is opened.
  useEffect(() => {
    if (settings.autoSummarize && !cached.takeaways) generate("takeaways");
    const ctrls = controllers.current;
    return () => {
      // Leaving mid-stream: keep whatever was generated so far.
      for (const [s, c] of Object.entries(ctrls)) {
        c.abort();
        const partial = textsRef.current[s];
        if (partial?.trim()) onSaveRef.current(s, partial);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.video_id]);

  const select = (s: string) => {
    setStyle(s);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  const text = texts[style] ?? "";
  useEffect(() => onActiveText?.(text), [text, onActiveText]);
  const isBusy = !!busy[style];
  const error = errors[style];
  const label = styles.find((s) => s.id === style)?.label ?? "Summary";
  const Icon = ICONS[style] ?? Sparkles;

  const asMarkdown = () =>
    `# ${video.title}\n\n_${label} · ${video.author} · https://youtu.be/${video.video_id}_\n\n${text}\n`;

  const share = async () => {
    try {
      await navigator.share({ title: video.title, text: `${video.title}\n\n${text}`, url: `https://youtu.be/${video.video_id}` });
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast("Sharing isn't available here", "error");
    }
  };

  const tool = "size-9 text-zinc-500 dark:text-zinc-400";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="no-scrollbar fade-x flex shrink-0 gap-2 overflow-x-auto px-5 pt-4 pb-3 sm:px-6 lg:pt-5 xl:px-8">
        {styles.map((s) => {
          const I = ICONS[s.id] ?? Sparkles;
          return (
            <Pill key={s.id} active={style === s.id} onClick={() => select(s.id)}>
              <I className="size-4" />
              {s.label}
              {busy[s.id] && <span className="size-1.5 animate-pulse rounded-full bg-brand-500" />}
            </Pill>
          );
        })}
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-12 sm:px-6 xl:px-8">
        {error && (
          <div className="mt-3 mb-6 flex items-start gap-3 rounded-2xl bg-red-50 p-5 text-sm text-red-700 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/20">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div className="flex-1 leading-relaxed">
              <p>{error}</p>
              <button onClick={() => generate(style)} className="mt-2 font-semibold underline underline-offset-2">
                Try again
              </button>
            </div>
          </div>
        )}

        {!text && !isBusy && !error && (
          <div className="flex flex-col items-center py-16 text-center">
            <div className="brand-gradient flex size-16 items-center justify-center rounded-3xl text-white shadow-lg shadow-brand-600/25">
              <Icon className="size-8" />
            </div>
            <h3 className="mt-5 text-lg font-semibold tracking-tight">{label}</h3>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">{DESCRIPTIONS[style]}</p>
            <button
              onClick={() => generate(style)}
              className="brand-gradient mt-7 inline-flex h-12 items-center gap-2 rounded-full px-7 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:brightness-110 active:scale-[0.98]"
            >
              <Sparkles className="size-4" /> Generate
            </button>
          </div>
        )}

        {isBusy && !text && (
          <div className="space-y-4 pt-4" aria-label="Generating">
            <p className="mb-6 flex items-center gap-2 text-sm text-zinc-500">
              <BookOpenText className="size-4 animate-pulse" /> Reading the transcript…
            </p>
            {[92, 80, 86, 64, 75, 50].map((w, i) => (
              <div key={i} className="shimmer h-4 rounded-md bg-zinc-200/70 dark:bg-ink-800" style={{ width: `${w}%` }} />
            ))}
          </div>
        )}

        {text && (
          <article className="animate-fade-in">
            {/* Doc header: what this is + its actions, so no footer bar eats screen space. */}
            <div className="mt-1 mb-5 flex items-center gap-2 border-b border-zinc-200/80 pb-3 dark:border-ink-700/80">
              <p className="flex min-w-0 flex-1 items-center gap-2 text-[13px] font-medium text-zinc-500 dark:text-zinc-400">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-400">
                  <Icon className="size-3.5" />
                </span>
                <span className="truncate">{label}</span>
                <span aria-hidden className="text-zinc-300 dark:text-zinc-600">•</span>
                <span className="shrink-0">{isBusy ? "Writing…" : readingTime(text)}</span>
              </p>
              {isBusy ? (
                <button
                  onClick={() => stop(style)}
                  className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-zinc-100 px-4 text-sm font-medium ring-1 ring-zinc-200 transition hover:bg-zinc-200 dark:bg-ink-800 dark:ring-ink-700"
                >
                  <Square className="size-3 fill-current" /> Stop
                </button>
              ) : (
                <div className="-mr-2 flex shrink-0 items-center">
                  <IconButton label="Copy" onClick={() => copy(text)} className={tool}>
                    <Copy className="size-[18px]" />
                  </IconButton>
                  <IconButton
                    label="Download as Markdown"
                    onClick={() => downloadFile(`${slugify(video.title)}-${style}.md`, asMarkdown())}
                    className={tool}
                  >
                    <Download className="size-[18px]" />
                  </IconButton>
                  {"share" in navigator && (
                    <IconButton label="Share" onClick={share} className={tool}>
                      <Share2 className="size-[18px]" />
                    </IconButton>
                  )}
                  <IconButton label="Regenerate" onClick={() => generate(style)} className={tool}>
                    <RefreshCw className="size-[18px]" />
                  </IconButton>
                </div>
              )}
            </div>
            <Markdown streaming={isBusy}>{text}</Markdown>
          </article>
        )}
      </div>
    </div>
  );
}
