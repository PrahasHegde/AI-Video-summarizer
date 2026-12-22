import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  ClipboardPaste,
  Clock3,
  Languages,
  Link2,
  ListChecks,
  MessageSquareText,
  MousePointerClick,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { HistoryEntry } from "../lib/storage";
import { findYouTubeLink, fmtDuration, isTypingTarget, timeAgo } from "../lib/format";
import { Kbd } from "./ShortcutsSheet";

type Props = {
  error: string | null;
  history: HistoryEntry[];
  onSubmit: (url: string) => void;
  onOpen: (entry: HistoryEntry) => void;
  onRemove: (videoId: string) => void;
};

const STEPS = [
  { icon: Link2, title: "Paste a link", text: "Any YouTube video, Short or live replay." },
  { icon: Sparkles, title: "Get the gist", text: "A streaming summary in the style you choose." },
  { icon: MousePointerClick, title: "Jump and ask", text: "Tap any timestamp, or chat with the video." },
];

const FEATURES = [
  { icon: ListChecks, title: "Six summary styles", text: "Takeaways, chapters, deep dive, ELI5, study notes, action items." },
  { icon: MessageSquareText, title: "Chat with the video", text: "Answers grounded in the transcript, with sources." },
  { icon: Languages, title: "Any language", text: "Read a summary in your language, whatever the video's." },
];

export function Home({ error, history, onSubmit, onOpen, onRemove }: Props) {
  const [url, setUrl] = useState("");
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const canPaste = typeof navigator !== "undefined" && !!navigator.clipboard?.readText;
  const finePointer = typeof matchMedia !== "undefined" && matchMedia("(pointer: fine)").matches;

  useEffect(() => {
    // Autofocus on desktop only; on phones it would pop the keyboard up immediately.
    if (finePointer) inputRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !isTypingTarget(e.target)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    // Paste a YouTube link anywhere on the page to open it.
    const onPaste = (e: ClipboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const link = findYouTubeLink(e.clipboardData?.getData("text") ?? "");
      if (link) {
        e.preventDefault();
        setUrl(link);
        onSubmit(link);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  }, [onSubmit, finePointer]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (url.trim()) onSubmit(url.trim());
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const link = findYouTubeLink(text);
      setUrl(link ?? text.trim());
      if (link) onSubmit(link);
      else inputRef.current?.focus();
    } catch {
      inputRef.current?.focus();
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter((h) => `${h.title} ${h.author}`.toLowerCase().includes(q));
  }, [history, query]);

  return (
    <div className="glow flex min-h-full flex-col">
      <div className="mx-auto w-full max-w-4xl flex-1 px-5 pt-12 pb-16 sm:px-8 sm:pt-24 lg:pt-28">
        <div className="animate-slide-up text-center">
          <div className="mx-auto mb-7 inline-flex items-center gap-2 rounded-full bg-white/70 px-3.5 py-1.5 text-xs font-medium text-zinc-600 ring-1 ring-zinc-200 backdrop-blur dark:bg-white/5 dark:text-zinc-400 dark:ring-white/10">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
            </span>
            AI video summaries, powered by Gemini
          </div>
          <h1 className="text-[2.6rem] leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl lg:text-7xl">
            Watch less. <span className="text-brand-gradient">Know more.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-pretty text-zinc-600 sm:text-lg dark:text-zinc-400">
            Paste a YouTube link for an instant summary, then chat with the video and jump straight to the moments that matter.
          </p>
        </div>

        <form onSubmit={submit} className="mx-auto mt-10 max-w-2xl animate-slide-up [animation-delay:60ms] sm:mt-12">
          <div className="flex flex-col gap-2 rounded-3xl bg-white p-2 shadow-xl shadow-zinc-900/5 ring-1 ring-zinc-200 transition focus-within:shadow-brand-500/10 focus-within:ring-2 focus-within:ring-brand-500/60 sm:flex-row sm:items-center sm:rounded-full dark:bg-ink-900 dark:shadow-black/30 dark:ring-ink-700">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 pl-3 sm:pl-4">
              <Link2 className="size-5 shrink-0 text-zinc-400" />
              <input
                ref={inputRef}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Paste a YouTube link…"
                inputMode="url"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="go"
                aria-label="YouTube video link"
                className="h-12 min-w-0 flex-1 bg-transparent text-base sm:h-14 outline-none placeholder:text-zinc-400"
              />
              {url ? (
                <button
                  type="button"
                  aria-label="Clear"
                  onClick={() => {
                    setUrl("");
                    inputRef.current?.focus();
                  }}
                  className="rounded-full p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-white/10"
                >
                  <X className="size-4" />
                </button>
              ) : (
                canPaste && (
                  <button
                    type="button"
                    onClick={paste}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/10"
                  >
                    <ClipboardPaste className="size-4" /> Paste
                  </button>
                )
              )}
            </div>
            <button
              type="submit"
              disabled={!url.trim()}
              className="brand-gradient inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-7 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:shadow-none sm:rounded-full"
            >
              Summarize <ArrowRight className="size-5" />
            </button>
          </div>
          {error && (
            <div role="alert" className="mt-3 flex animate-fade-in items-start gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/20">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {finePointer && (
            <p className="mt-4 hidden items-center justify-center gap-1.5 text-xs text-zinc-500 sm:flex">
              Tip: paste a link anywhere on this page, or press <Kbd>/</Kbd> to focus.
            </p>
          )}
        </form>

        {history.length > 0 ? (
          <section className="mx-auto mt-16 max-w-3xl animate-slide-up [animation-delay:120ms] sm:mt-20" aria-labelledby="recent">
            <div className="mb-5 flex items-center gap-3">
              <h2 id="recent" className="flex items-center gap-2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
                <Clock3 className="size-4" /> Recent
              </h2>
              {history.length > 4 && (
                <label className="ml-auto flex h-9 w-48 items-center gap-2 rounded-full bg-white px-3 ring-1 ring-zinc-200 focus-within:ring-2 focus-within:ring-brand-500/60 sm:w-60 dark:bg-ink-900 dark:ring-ink-700">
                  <Search className="size-4 shrink-0 text-zinc-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search history"
                    aria-label="Search history"
                    className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-zinc-400 sm:text-sm"
                  />
                </label>
              )}
            </div>
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-500">Nothing matches “{query}”.</p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {filtered.map((h) => {
                  const nSummaries = Object.keys(h.summaries ?? {}).length;
                  const nChat = (h.chat ?? []).filter((m) => m.role === "user").length;
                  return (
                    <li key={h.video_id} className="group relative">
                      <button
                        type="button"
                        onClick={() => onOpen(h)}
                        className="flex w-full items-center gap-4 rounded-2xl bg-white p-3 text-left ring-1 ring-zinc-200 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-zinc-900/5 hover:ring-zinc-300 active:scale-[0.99] dark:bg-ink-900 dark:ring-ink-700 dark:hover:ring-zinc-600"
                      >
                        <div className="relative aspect-video w-28 shrink-0 sm:w-32 overflow-hidden rounded-xl bg-zinc-200 dark:bg-ink-800">
                          <img src={h.thumbnail} alt="" loading="lazy" className="size-full object-cover transition group-hover:scale-105" />
                          {h.duration > 0 && (
                            <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[10px] font-medium text-white">
                              {fmtDuration(h.duration)}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 pr-8">
                          <p className="line-clamp-2 text-sm leading-snug font-medium">{h.title}</p>
                          <p className="mt-1.5 truncate text-xs text-zinc-500">
                            {h.author}
                            {h.author && " · "}
                            {timeAgo(h.savedAt)}
                          </p>
                          {(nSummaries > 0 || nChat > 0) && (
                            <div className="mt-2 flex gap-1.5">
                              {nSummaries > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-brand-500/10 px-2 py-0.5 text-[10px] font-semibold text-brand-600 dark:text-brand-400">
                                  <Sparkles className="size-3" /> {nSummaries}
                                </span>
                              )}
                              {nChat > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-ink-800 dark:text-zinc-300">
                                  <MessageSquareText className="size-3" /> {nChat}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${h.title} from history`}
                        onClick={() => onRemove(h.video_id)}
                        className="absolute top-2.5 right-2.5 rounded-full p-2 text-zinc-400 transition hover:bg-zinc-100 hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 dark:hover:bg-white/10"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : (
          <>
            <section className="mt-20 animate-slide-up [animation-delay:120ms] sm:mt-24" aria-labelledby="how">
              <h2 id="how" className="mb-8 text-center text-xs font-semibold tracking-[0.14em] text-zinc-500 uppercase">
                How it works
              </h2>
              <ol className="grid gap-6 sm:grid-cols-3 sm:gap-8">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex items-start gap-4 sm:flex-col sm:items-center sm:text-center">
                    <span className="brand-gradient flex size-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg shadow-brand-600/20">
                      <s.icon className="size-5" />
                    </span>
                    <div>
                      <h3 className="text-[15px] font-semibold">
                        <span className="text-zinc-400">{i + 1}.</span> {s.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{s.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
            <section className="mt-16 grid animate-slide-up gap-4 [animation-delay:180ms] sm:mt-20 sm:grid-cols-3 sm:gap-5">
              {FEATURES.map((f) => (
                <div key={f.title} className="rounded-3xl bg-white/70 p-6 ring-1 ring-zinc-200 backdrop-blur dark:bg-white/[0.03] dark:ring-white/10">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-500/10"><f.icon className="size-5 text-brand-500" /></span>
                  <h3 className="mt-4 text-[15px] font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{f.text}</p>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
      <footer className="mx-auto w-full max-w-4xl border-t border-zinc-200/70 px-5 pt-6 pb-[calc(env(safe-area-inset-bottom)+1.75rem)] text-center text-xs text-zinc-500 sm:px-8 dark:border-white/5">
        Summaries are AI-generated and can contain mistakes. Check important details against the video.
      </footer>
    </div>
  );
}
