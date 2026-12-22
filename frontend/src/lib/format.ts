export function fmtTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function fmtDuration(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${Math.max(1, m)} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

export function parseTime(ts: string): number {
  return ts.split(":").reduce((acc, part) => acc * 60 + Number(part), 0);
}

export function timeAgo(ms: number): string {
  const diff = (Date.now() - ms) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(ms).toLocaleDateString();
}

/** Extract a YouTube URL or ID out of arbitrary shared text. */
export function findYouTubeLink(text: string): string | null {
  const m = text.match(
    /(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\/[^\s]+/i,
  );
  if (m) return m[0];
  const id = text.trim().match(/^[A-Za-z0-9_-]{11}$/);
  return id ? id[0] : null;
}

export function looksLikeYouTube(text: string): boolean {
  return findYouTubeLink(text) !== null;
}

export function downloadFile(name: string, content: string, type = "text/markdown") {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "video"
  );
}

export const LANGUAGES = [
  ["auto", "Auto (English)"],
  ["English", "English"],
  ["Spanish", "Español"],
  ["French", "Français"],
  ["German", "Deutsch"],
  ["Portuguese", "Português"],
  ["Italian", "Italiano"],
  ["Hindi", "हिन्दी"],
  ["Kannada", "ಕನ್ನಡ"],
  ["Tamil", "தமிழ்"],
  ["Telugu", "తెలుగు"],
  ["Marathi", "मराठी"],
  ["Bengali", "বাংলা"],
  ["Japanese", "日本語"],
  ["Korean", "한국어"],
  ["Chinese (Simplified)", "简体中文"],
  ["Arabic", "العربية"],
  ["Russian", "Русский"],
] as const;

/** Same rules as the backend: watch?v=, youtu.be/, shorts/, embed/, live/, or a bare 11-char id. */
export function extractVideoId(input: string): string | null {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const patterns = [
    /(?:v=|vi=)([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /youtube(?:-nocookie)?\.com\/(?:embed|shorts|live|v|e)\/([A-Za-z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = s.match(p);
    if (m) return m[1];
  }
  return null;
}

export type Moment = { t: number; label: string };

/** One timestamp: 1:23, 01:02:03, and the occasional sloppy 0:1. */
export const TS = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{1,2}`;
/** A bracket holding one or more timestamps: [1:23], [1:23 - 2:45], [2:04, 2:36 and 3:10]. */
export const TS_BRACKET = new RegExp(String.raw`\[((?:\s*${TS}\s*(?:,|-|–|—|and|&)?)+)\](?!\()`, "g");
const TS_ONE = new RegExp(TS, "g");

/** Timestamps cited in a summary, each labelled with the line it appears on. */
export function extractMoments(markdown: string, max = 40): Moment[] {
  const seen = new Set<number>();
  const out: Moment[] = [];
  for (const line of markdown.split("\n")) {
    const stamps = [...line.matchAll(TS_BRACKET)].flatMap((b) => b[1].match(TS_ONE) ?? []);
    if (!stamps.length) continue;
    const label = line
      .replace(TS_BRACKET, "")
      .replace(/<[^>]+>/g, "")
      .replace(/[#*_>`]|^\s*[-\d.]+\s/g, "")
      .replace(/\s+/g, " ")
      .replace(/^[\s:–—-]+|[\s:–—-]+$/g, "")
      .trim();
    for (const s of stamps) {
      const t = parseTime(s);
      if (seen.has(t)) continue;
      seen.add(t);
      out.push({ t, label: label.length > 90 ? label.slice(0, 88) + "…" : label });
      if (out.length >= max) return out.sort((a, b) => a.t - b.t);
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

export function readingTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 230))} min read`;
}

/** Run a navigation state change with a View Transition where supported (and motion is OK). */
export function withViewTransition(update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  doc.startViewTransition(update);
}

export function isTypingTarget(el: EventTarget | null): boolean {
  const t = el as HTMLElement | null;
  if (!t) return false;
  return t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
}
