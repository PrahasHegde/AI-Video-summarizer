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
