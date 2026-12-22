import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ClipboardPaste,
  Clock3,
  Link2,
  ListChecks,
  Loader2,
  MessageSquareText,
  MousePointerClick,
  Trash2,
  AlertCircle,
} from "lucide-react";
import type { HistoryEntry } from "../lib/storage";
import { findYouTubeLink, fmtDuration, timeAgo } from "../lib/format";

type Props = {
  loading: boolean;
  error: string | null;
  history: HistoryEntry[];
  onSubmit: (url: string) => void;
  onOpen: (entry: HistoryEntry) => void;
  onRemove: (videoId: string) => void;
};

const FEATURES = [
  { icon: ListChecks, title: "Six summary styles", text: "Takeaways, chapters, deep dive, ELI5, study notes, action items." },
  { icon: MessageSquareText, title: "Chat with the video", text: "Ask anything. Answers cite the exact moment." },
  { icon: MousePointerClick, title: "Tap to jump", text: "Every timestamp seeks the player instantly." },
];

export function Home({ loading, error, history, onSubmit, onOpen, onRemove }: Props) {
  const [url, setUrl] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const canPaste = typeof navigator !== "undefined" && !!navigator.clipboard?.readText;

  useEffect(() => {
    // Autofocus on desktop only; on phones it would pop the keyboard up immediately.
    if (matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
  }, []);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (url.trim() && !loading) onSubmit(url.trim());
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const link = findYouTubeLink(text) ?? text.trim();
      setUrl(link);
      if (findYouTubeLink(text)) onSubmit(link);
    } catch {
      inputRef.current?.focus();
    }
  };

  return (
    <div className="glow min-h-full">
      <div className="mx-auto w-full max-w-3xl px-4 pt-10 pb-16 sm:pt-20">
        <div className="animate-slide-up text-center">
          <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-zinc-600 ring-1 ring-zinc-200 backdrop-blur dark:bg-white/5 dark:text-zinc-400 dark:ring-white/10">
            <span className="size-1.5 rounded-full bg-emerald-500" /> Powered by Gemini
          </div>
          <h1 className="text-[2.1rem] leading-[1.1] font-bold tracking-tight text-balance sm:text-5xl">
            Watch less. <span className="text-brand-gradient">Know more.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-pretty text-zinc-600 sm:text-lg dark:text-zinc-400">
            Paste a YouTube link to get an instant summary, chat with the video, and jump straight to the
            moments that matter.
          </p>
        </div>

        <form onSubmit={submit} className="mt-8 animate-slide-up [animation-delay:60ms]">
          <div className="flex flex-col gap-2 rounded-3xl bg-white p-2 shadow-xl shadow-zinc-900/5 ring-1 ring-zinc-200 transition focus-within:ring-2 focus-within:ring-brand-500/60 sm:flex-row sm:items-center sm:rounded-full dark:bg-ink-900 dark:shadow-black/30 dark:ring-ink-700">
            <div className="flex min-w-0 flex-1 items-center gap-2 pl-3">
              <Link2 className="size-5 shrink-0 text-zinc-400" />
              <input
                ref={inputRef}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="youtube.com/watch?v=…"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="go"
                aria-label="YouTube video link"
                className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-zinc-400"
              />
              {canPaste && !url && (
                <button
                  type="button"
                  onClick={paste}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/10"
                >
                  <ClipboardPaste className="size-4" /> Paste
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={!url.trim() || loading}
              className="brand-gradient inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-6 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:shadow-none sm:rounded-full"
            >
              {loading ? (
                <>
                  <Loader2 className="size-5 animate-spin" /> Loading…
                </>
              ) : (
                <>
                  Summarize <ArrowRight className="size-5" />
                </>
              )}
            </button>
          </div>
          {error && (
            <div className="mt-3 flex animate-fade-in items-start gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/20">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </form>

        {history.length > 0 ? (
          <section className="mt-12 animate-slide-up [animation-delay:120ms]">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
              <Clock3 className="size-4" /> Recent
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {history.map((h) => (
                <li key={h.video_id} className="group relative">
                  <button
                    type="button"
                    onClick={() => onOpen(h)}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white p-2 text-left ring-1 ring-zinc-200 transition hover:ring-zinc-300 active:scale-[0.99] dark:bg-ink-900 dark:ring-ink-700 dark:hover:ring-zinc-600"
                  >
                    <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl bg-zinc-200 dark:bg-ink-800">
                      <img src={h.thumbnail} alt="" loading="lazy" className="size-full object-cover" />
                      <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[10px] font-medium text-white">
                        {fmtDuration(h.duration)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 pr-8">
                      <p className="line-clamp-2 text-sm leading-snug font-medium">{h.title}</p>
                      <p className="mt-1 truncate text-xs text-zinc-500">
                        {h.author}
                        {h.author && " · "}
                        {timeAgo(h.savedAt)}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${h.title} from history`}
                    onClick={() => onRemove(h.video_id)}
                    className="absolute top-2 right-2 rounded-full p-2 text-zinc-400 transition hover:bg-zinc-100 hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 dark:hover:bg-white/10"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <section className="mt-12 grid animate-slide-up gap-3 [animation-delay:120ms] sm:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded-2xl bg-white/70 p-4 ring-1 ring-zinc-200 backdrop-blur dark:bg-white/[0.03] dark:ring-white/10"
              >
                <f.icon className="size-5 text-brand-500" />
                <h3 className="mt-3 text-sm font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{f.text}</p>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
