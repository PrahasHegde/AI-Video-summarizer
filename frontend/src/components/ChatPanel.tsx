import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { AlertCircle, ArrowUp, Copy, MessageSquareText, RotateCcw, Square, Trash2 } from "lucide-react";
import { ApiError, streamText, videoPayload, type ChatMessage, type VideoData } from "../lib/api";
import type { Settings } from "../lib/storage";
import { Markdown } from "./Markdown";
import { IconButton, useCopy } from "./ui";

const SUGGESTIONS = [
  "What's the single most important point?",
  "What evidence or examples are given?",
  "Which parts can I skip?",
  "What's said at the very end?",
  "List every tool, book or link mentioned",
  "What would a critic say about this?",
];

type Props = {
  video: VideoData;
  settings: Settings;
  initial: ChatMessage[];
  onSave: (messages: ChatMessage[]) => void;
  onInputFocus?: () => void;
  onInputBlur?: () => void;
};

const FOLLOW_UPS = ["Tell me more", "Give me an example", "Explain it more simply", "Where is this in the video?"];

export function ChatPanel({ video, settings, initial, onSave, onInputFocus, onInputBlur }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const copy = useCopy();

  useEffect(() => () => ctrl.current?.abort(), []);

  // Keep the newest message in view while streaming, unless the user scrolled up.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  // Auto-grow the textarea.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const send = async (text: string, base: ChatMessage[] = messages) => {
    const q = text.trim();
    if (!q || busy) return;
    const history: ChatMessage[] = [...base.filter((m) => !m.error), { role: "user", content: q }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    // On touch devices, close the keyboard so the answer (and the tab bar) are visible.
    if (!matchMedia("(pointer: fine)").matches) inputRef.current?.blur();
    stick.current = true;
    const c = new AbortController();
    ctrl.current = c;
    let answer = "";
    try {
      answer = await streamText(
        "/api/chat",
        {
          video: videoPayload(video),
          messages: history.map(({ role, content }) => ({ role, content })),
          model: settings.model,
          language: settings.language,
        },
        {
          signal: c.signal,
          onText: (t) => {
            answer = t;
            setMessages([...history, { role: "assistant", content: t }]);
          },
        },
      );
      const done: ChatMessage[] = [...history, { role: "assistant", content: answer }];
      setMessages(done);
      onSave(done);
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        const done: ChatMessage[] = answer ? [...history, { role: "assistant", content: answer }] : history;
        setMessages(done);
        onSave(done);
      } else {
        const msg = e instanceof ApiError ? e.message : "Something went wrong.";
        setMessages([...history, { role: "assistant", content: msg, error: true }]);
        onSave(history);
      }
    } finally {
      setBusy(false);
      ctrl.current = null;
    }
  };

  const retry = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    const idx = messages.lastIndexOf(lastUser);
    send(lastUser.content, messages.slice(0, idx));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends on desktop; on touch keyboards Enter inserts a newline.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) {
      e.preventDefault();
      send(input);
    }
  };

  const clear = () => {
    ctrl.current?.abort();
    setMessages([]);
    onSave([]);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-6 sm:px-6 xl:px-8">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center pt-10 pb-6 text-center">
            <div className="flex size-16 items-center justify-center rounded-3xl bg-brand-500/10 text-brand-500">
              <MessageSquareText className="size-7" />
            </div>
            <h3 className="mt-5 text-lg font-semibold tracking-tight">Ask anything about this video</h3>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Answers come from the transcript and link to the exact moment.
            </p>
            <div className="mt-8 flex w-full max-w-md flex-col gap-2.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-2xl bg-white px-4 py-3 text-left text-sm text-zinc-700 shadow-sm shadow-zinc-900/[0.02] ring-1 ring-zinc-200 transition hover:bg-zinc-100 active:scale-[0.98] dark:bg-ink-850 dark:text-zinc-300 dark:ring-ink-700 dark:hover:bg-ink-800"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex justify-end">
              <button
                onClick={clear}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-red-500"
              >
                <Trash2 className="size-3.5" /> Clear chat
              </button>
            </div>
            {messages.map((m, i) => {
              const last = i === messages.length - 1;
              if (m.role === "user")
                return (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[85%] rounded-3xl rounded-br-lg bg-zinc-900 px-5 py-3 text-[15px] leading-relaxed whitespace-pre-wrap text-white dark:bg-white dark:text-zinc-900">
                      {m.content}
                    </div>
                  </div>
                );
              if (m.error)
                return (
                  <div
                    key={i}
                    className="flex items-start gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/20"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <div className="flex-1">{m.content}</div>
                    {last && (
                      <button onClick={retry} className="inline-flex items-center gap-1 font-semibold">
                        <RotateCcw className="size-3.5" /> Retry
                      </button>
                    )}
                  </div>
                );
              return (
                <div key={i} className="group">
                  {m.content ? (
                    <Markdown streaming={busy && last} className="prose-sm sm:prose-base">
                      {m.content}
                    </Markdown>
                  ) : (
                    <div className="flex gap-1 py-2" aria-label="Thinking">
                      {[0, 150, 300].map((d) => (
                        <span
                          key={d}
                          className="size-2 animate-bounce rounded-full bg-zinc-400"
                          style={{ animationDelay: `${d}ms` }}
                        />
                      ))}
                    </div>
                  )}
                  {m.content && !(busy && last) && (
                    <div className="mt-2 -ml-2 flex opacity-70 transition group-hover:opacity-100">
                      <IconButton label="Copy answer" onClick={() => copy(m.content)} className="size-8">
                        <Copy className="size-4" />
                      </IconButton>
                      {last && (
                        <IconButton label="Regenerate answer" onClick={retry} className="size-8">
                          <RotateCcw className="size-4" />
                        </IconButton>
                      )}
                    </div>
                  )}
                  {last && m.content && !busy && (
                    <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 sm:-mx-6 sm:px-6 xl:-mx-8 xl:px-8">
                      {FOLLOW_UPS.map((f) => (
                        <button
                          key={f}
                          onClick={() => send(f)}
                          className="shrink-0 rounded-full bg-white px-3.5 py-2 text-xs font-medium text-zinc-600 ring-1 ring-zinc-200 transition hover:bg-zinc-100 active:scale-95 dark:bg-ink-850 dark:text-zinc-300 dark:ring-ink-700 dark:hover:bg-ink-800"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <form
        onSubmit={onSubmit}
        className="shrink-0 border-t border-zinc-200 bg-zinc-50/95 px-4 py-3 backdrop-blur sm:px-5 dark:border-ink-700 dark:bg-ink-950/95 lg:border-0 lg:bg-transparent lg:px-6 lg:pt-2 lg:pb-6 lg:dark:bg-transparent xl:px-8"
      >
        <div className="flex items-end gap-2 rounded-3xl bg-white p-1.5 pl-5 shadow-sm shadow-zinc-900/[0.03] ring-1 ring-zinc-200 transition focus-within:ring-2 focus-within:ring-brand-500/60 dark:bg-ink-900 dark:ring-ink-700">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={onInputFocus}
            onBlur={onInputBlur}
            rows={1}
            placeholder="Ask about this video…"
            aria-label="Your question"
            enterKeyHint="send"
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-base outline-none placeholder:text-zinc-400"
          />
          {busy ? (
            <button
              type="button"
              aria-label="Stop"
              onClick={() => ctrl.current?.abort()}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
            >
              <Square className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send"
              // Keep focus in the textarea: on phones a blur would close the keyboard and shift the
              // layout mid-tap, so the tap would miss the button.
              onPointerDown={(e) => e.preventDefault()}
              disabled={!input.trim()}
              className="brand-gradient flex size-10 shrink-0 items-center justify-center rounded-full text-white transition active:scale-95 disabled:opacity-40"
            >
              <ArrowUp className="size-5" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
