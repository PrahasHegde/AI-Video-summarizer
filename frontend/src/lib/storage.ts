import { useCallback, useEffect, useState } from "react";
import type { ChatMessage, Segment, VideoData } from "./api";

export type Theme = "system" | "light" | "dark";

export type Settings = {
  model: string;
  language: string;
  apiKey: string;
  accessCode: string;
  theme: Theme;
  autoSummarize: boolean;
};

export type HistoryEntry = {
  video_id: string;
  title: string;
  author: string;
  thumbnail: string;
  duration: number;
  savedAt: number;
  summaries: Record<string, string>;
  chat: ChatMessage[];
  /** Transcript Gemini generated (only for videos without usable captions). */
  aiSegments?: Segment[];
};

const SETTINGS_KEY = "vidsum:settings";
const HISTORY_KEY = "vidsum:history";
const HISTORY_LIMIT = 40;

export const DEFAULT_SETTINGS: Settings = {
  model: "",
  language: "auto",
  apiKey: "",
  accessCode: "",
  theme: "system",
  autoSummarize: true,
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; /* storage full or disabled: the app still works, it just won't remember */
  }
}

/** Save history; if storage is full, drop the oldest entries until it fits. */
function writeHistory(history: HistoryEntry[]) {
  let h = history;
  while (!write(HISTORY_KEY, h) && h.length > 1) h = h.slice(0, -1);
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => read(SETTINGS_KEY, DEFAULT_SETTINGS));
  useEffect(() => {
    write(SETTINGS_KEY, settings);
  }, [settings]);
  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);
  return [settings, update] as const;
}

export function useHistory() {
  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => writeHistory(history), [history]);

  const upsert = useCallback((video: VideoData, patch: Partial<HistoryEntry> = {}) => {
    setHistory((h) => {
      const existing = h.find((e) => e.video_id === video.video_id);
      const entry: HistoryEntry = {
        video_id: video.video_id,
        title: video.title,
        author: video.author,
        thumbnail: video.thumbnail,
        duration: video.duration || existing?.duration || 0,
        summaries: existing?.summaries ?? {},
        chat: existing?.chat ?? [],
        aiSegments: existing?.aiSegments,
        ...patch,
        savedAt: Date.now(),
      };
      return [entry, ...h.filter((e) => e.video_id !== video.video_id)].slice(0, HISTORY_LIMIT);
    });
  }, []);

  const patch = useCallback((videoId: string, fn: (e: HistoryEntry) => Partial<HistoryEntry>) => {
    setHistory((h) => h.map((e) => (e.video_id === videoId ? { ...e, ...fn(e) } : e)));
  }, []);

  const remove = useCallback((videoId: string) => {
    setHistory((h) => h.filter((e) => e.video_id !== videoId));
  }, []);

  const clear = useCallback(() => setHistory([]), []);

  return { history, upsert, patch, remove, clear };
}

export function applyTheme(theme: Theme) {
  const dark =
    theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((m) => m.setAttribute("content", dark ? "#0b0b0f" : "#fafafa"));
}
