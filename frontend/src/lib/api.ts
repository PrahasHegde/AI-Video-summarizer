export type Segment = { start: number; duration: number; text: string };

export type VideoData = {
  video_id: string;
  title: string;
  author: string;
  thumbnail: string;
  language: string;
  language_code: string;
  is_generated: boolean;
  duration: number;
  segments: Segment[];
  /** "youtube" = real captions. "none" = no captions; Gemini must transcribe the video. */
  transcript_source: "youtube" | "none" | "ai";
  transcript_note: string;
};

export type ModelInfo = { id: string; label: string; hint: string };
export type StyleInfo = { id: string; label: string };

export type AppConfig = {
  has_server_key: boolean;
  requires_access_code: boolean;
  models: ModelInfo[];
  default_model: string;
  styles: StyleInfo[];
};

export type ChatMessage = { role: "user" | "assistant"; content: string; error?: boolean };

const ERROR_MARKER = "[[VIDSUM_ERROR]]";
const RESET_MARKER = "[[VIDSUM_RESET]]";

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

/* ------------------------------------------------------------------ auth -- */

let auth = { apiKey: "", accessCode: "" };

/** Called by the app whenever settings change, so every request carries the credentials. */
export function setAuth(next: { apiKey: string; accessCode: string }) {
  auth = next;
}

function headers(): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (auth.apiKey) h["X-Gemini-Key"] = auth.apiKey;
  if (auth.accessCode) h["X-Access-Code"] = auth.accessCode;
  return h;
}

/* --------------------------------------------------------------- helpers -- */

async function errorFrom(res: Response): Promise<ApiError> {
  try {
    const body = await res.json();
    const detail = body.error ?? body.detail;
    const message = typeof detail === "string" ? detail : `Request failed (${res.status})`;
    return new ApiError(message, res.status);
  } catch {
    if (res.status === 504) return new ApiError("The server took too long to respond. Please try again.", 504);
    return new ApiError(`Request failed (${res.status})`, res.status);
  }
}

async function post(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: headers(), body: JSON.stringify(body), signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("Can't reach the VidSum server. Check your connection and try again.");
  }
  if (!res.ok) throw await errorFrom(res);
  return res;
}

/** What the server needs to answer about a video (it keeps no state between requests). */
export function videoPayload(v: VideoData) {
  return { video_id: v.video_id, title: v.title, author: v.author, segments: v.segments };
}

/* ------------------------------------------------------------- endpoints -- */

export async function getConfig(): Promise<AppConfig> {
  const res = await fetch("/api/config");
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

export async function checkAccess(): Promise<void> {
  await post("/api/access", {});
}

export async function getVideo(url: string, signal?: AbortSignal): Promise<VideoData> {
  const res = await post("/api/video", { url }, signal);
  return res.json();
}

/**
 * POST and stream the plain-text response. `onText` receives the full text so far.
 * Resolves with the final text; rejects with ApiError if the server reports an error.
 */
export async function streamText(
  path: string,
  body: unknown,
  opts: { signal?: AbortSignal; onText: (text: string) => void },
): Promise<string> {
  const res = await post(path, body, opts.signal);
  if (!res.body) throw new ApiError("Empty response from server.");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    // A model failed mid-answer and the server switched to another: start over.
    const resetAt = text.lastIndexOf(RESET_MARKER);
    if (resetAt >= 0) text = text.slice(resetAt + RESET_MARKER.length);
    const errAt = text.indexOf(ERROR_MARKER);
    if (errAt >= 0) {
      const rest = await drain(reader, decoder);
      const message = (text + rest).slice(errAt + ERROR_MARKER.length).trim();
      const partial = text.slice(0, errAt).trimEnd();
      if (partial) opts.onText(partial);
      throw new ApiError(message || "Generation failed.");
    }
    opts.onText(withoutPartialMarker(text));
  }
  text += decoder.decode();
  return text;
}

/** Hide the start of a control marker that was split across network chunks. */
function withoutPartialMarker(text: string): string {
  const at = text.lastIndexOf("[[");
  if (at < 0) return text;
  const tail = text.slice(at);
  return RESET_MARKER.startsWith(tail) || ERROR_MARKER.startsWith(tail) ? text.slice(0, at) : text;
}

async function drain(reader: ReadableStreamDefaultReader<Uint8Array>, decoder: TextDecoder) {
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + decoder.decode();
    out += decoder.decode(value, { stream: true });
  }
}

/* ------------------------------------------------------ AI transcription -- */

// "[1:23] text", "1:23 - text", "- **[1:23]** text", and the "[83.43] text" form models sometimes emit.
const LINE_COLON = /^[\s\-*•]*\[?((?:\d{1,2}:)?\d{1,3}:\d{2})\]?\**\s*[-–:]?\s*(.+)$/;
const LINE_DOT = /^[\s\-*•]*\[((?:\d{1,2}\.)?\d{1,3}\.\d{2})\]\**\s*[-–:]?\s*(.+)$/;

function toSeconds(ts: string) {
  return ts.split(/[:.]/).reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** Parse "[m:ss] text" lines (as streamed by /api/transcribe) into segments. */
export function parseTranscript(text: string, complete: boolean): Segment[] {
  const lines = text.split("\n");
  if (!complete) lines.pop(); // the last line may still be streaming
  const segs: Segment[] = [];
  for (const line of lines) {
    const m = line.match(LINE_COLON) ?? line.match(LINE_DOT);
    if (!m) continue;
    const start = toSeconds(m[1]);
    const prev = segs[segs.length - 1];
    if (prev && start < prev.start) continue; // ignore out-of-order lines
    if (prev) prev.duration = Math.max(0, start - prev.start);
    segs.push({ start, duration: 0, text: m[2].trim() });
  }
  return segs;
}

export function transcribe(
  videoId: string,
  opts: { signal?: AbortSignal; onSegments: (segments: Segment[]) => void },
): Promise<Segment[]> {
  return streamText(
    "/api/transcribe",
    { video_id: videoId },
    { signal: opts.signal, onText: (t) => opts.onSegments(parseTranscript(t, false)) },
  ).then((t) => parseTranscript(t, true));
}
