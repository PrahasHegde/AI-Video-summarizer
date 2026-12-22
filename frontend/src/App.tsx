import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AlertTriangle, ArrowLeft, Download, Settings2, WifiOff } from "lucide-react";
import {
  ApiError,
  getConfig,
  getVideo,
  setAuth,
  type AppConfig,
  type ChatMessage,
  type Segment,
  type VideoData,
} from "./lib/api";
import { applyTheme, useHistory, useSettings, type HistoryEntry } from "./lib/storage";
import { extractVideoId, findYouTubeLink, withViewTransition } from "./lib/format";
import { useInstallPrompt, useOnline } from "./lib/pwa";
import { Home } from "./components/Home";
import { VideoView } from "./components/VideoView";
import { SettingsSheet } from "./components/SettingsSheet";
import { IconButton } from "./components/ui";
import { AccessGate } from "./components/AccessGate";

/** Video to open from the URL: ?v=ID, or a link shared into the installed app (?url= / ?text=). */
function linkFromLocation(): string | null {
  const p = new URLSearchParams(location.search);
  if (p.get("v")) return p.get("v");
  for (const key of ["url", "text", "title"]) {
    const found = findYouTubeLink(p.get(key) ?? "");
    if (found) return found;
  }
  return null;
}

/** The open video: shown immediately (player + skeleton) while its data loads. */
type Current = { id: string; data: VideoData | null; error: string | null };

function Logo() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <img src="/icon.svg" alt="" className="size-7 rounded-lg" />
      <span className="text-[17px]">VidSum</span>
    </span>
  );
}

const navigate = (update: () => void) => withViewTransition(() => flushSync(update));

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [configError, setConfigError] = useState(false);
  const [settings, updateSettings] = useSettings();
  const { history: saved, upsert, patch, remove, clear } = useHistory();
  const [current, setCurrent] = useState<Current | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const online = useOnline();
  const installer = useInstallPrompt();
  const loadCtrl = useRef<AbortController | null>(null);
  const pendingLink = useRef<string | null>(null); // link to open once the access code is entered
  const savedRef = useRef(saved);
  savedRef.current = saved;

  // Every API request reads credentials from here; set them before any effect fires.
  setAuth({ apiKey: settings.apiKey, accessCode: settings.accessCode });

  useEffect(() => {
    getConfig()
      .then(setConfig)
      .catch(() => setConfigError(true));
  }, []);

  useEffect(() => {
    applyTheme(settings.theme);
    if (settings.theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => applyTheme("system");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [settings.theme]);

  const load = useCallback(
    async (id: string) => {
      loadCtrl.current?.abort();
      const ctrl = new AbortController();
      loadCtrl.current = ctrl;
      setCurrent((c) => (c?.id === id ? { ...c, data: null, error: null } : c));
      try {
        let v = await getVideo(id, ctrl.signal);
        // No captions? Reuse the transcript Gemini generated last time, if we saved one.
        const cachedAi = savedRef.current.find((h) => h.video_id === v.video_id)?.aiSegments;
        if (!v.segments.length && cachedAi?.length) {
          const last = cachedAi[cachedAi.length - 1];
          v = { ...v, segments: cachedAi, transcript_source: "ai", duration: last.start + last.duration };
        }
        setCurrent((c) => (c?.id === id ? { ...c, data: v } : c));
        upsert(v);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        if (e instanceof ApiError && e.status === 401 && /access code/i.test(e.message)) {
          updateSettings({ accessCode: "" }); // wrong or missing code: show the gate again
          pendingLink.current = id;
          return;
        }
        const message = e instanceof ApiError ? e.message : "Something went wrong loading that video.";
        setCurrent((c) => (c?.id === id ? { ...c, error: message } : c));
      }
    },
    [upsert, updateSettings],
  );

  /** Open a video right away (player starts instantly) and fetch its transcript in the background. */
  const open = useCallback(
    (link: string, push = true) => {
      const id = extractVideoId(link);
      if (!id) {
        setError("That doesn't look like a YouTube link. Try a youtube.com or youtu.be URL.");
        return;
      }
      setError(null);
      const target = `/?v=${id}`;
      if (push && location.pathname + location.search !== target) window.history.pushState({ vidsum: true }, "", target);
      else window.history.replaceState(window.history.state, "", target);
      navigate(() => setCurrent({ id, data: null, error: null }));
      load(id);
    },
    [load],
  );

  // Open from the address bar on first load, and keep in sync with back/forward.
  useEffect(() => {
    const initial = linkFromLocation();
    if (initial) open(initial, false);
    const onPop = () => {
      const link = linkFromLocation();
      if (link) open(link, false);
      else {
        loadCtrl.current?.abort();
        navigate(() => setCurrent(null));
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);

  const entry = useMemo(() => saved.find((h) => h.video_id === current?.id), [saved, current?.id]);

  useEffect(() => {
    const title = current?.data?.title ?? entry?.title;
    document.title = current ? `${title ?? "Loading…"} · VidSum` : "VidSum: AI video summaries";
  }, [current, entry?.title]);

  const goHome = () => {
    setError(null);
    if (window.history.state?.vidsum && current) window.history.back();
    else {
      window.history.pushState({}, "", "/");
      loadCtrl.current?.abort();
      navigate(() => setCurrent(null));
    }
  };

  const effective = useMemo(
    () => ({ ...settings, model: settings.model || config?.default_model || "" }),
    [settings, config],
  );

  const videoId = current?.id;
  const saveSummary = useCallback(
    (style: string, text: string) => {
      if (videoId) patch(videoId, (e) => ({ summaries: { ...e.summaries, [style]: text } }));
    },
    [videoId, patch],
  );
  const saveTranscript = useCallback(
    (segments: Segment[]) => {
      if (!videoId || !segments.length) return;
      const last = segments[segments.length - 1];
      patch(videoId, () => ({ aiSegments: segments, duration: last.start + last.duration }));
    },
    [videoId, patch],
  );
  const saveChat = useCallback(
    (messages: ChatMessage[]) => {
      if (videoId) patch(videoId, () => ({ chat: messages }));
    },
    [videoId, patch],
  );
  const openFromHistory = useCallback((h: HistoryEntry) => open(h.video_id), [open]);
  const submit = useCallback((u: string) => open(u), [open]);

  const needsKey = config && !config.has_server_key && !settings.apiKey;
  const locked = !!config?.requires_access_code && !settings.accessCode && !settings.apiKey;
  const loading = !!current && !current.data && !current.error;
  const headerTitle = current ? (current.data?.title ?? entry?.title ?? "") : "";

  const unlock = (code: string) => {
    updateSettings({ accessCode: code });
    setError(null);
    const link = pendingLink.current ?? linkFromLocation();
    pendingLink.current = null;
    if (link) open(link, false);
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {loading && (
        <div className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden" role="progressbar" aria-label="Loading video">
          <div className="brand-gradient h-full w-1/3 animate-[loading_1.1s_ease-in-out_infinite]" />
        </div>
      )}

      <header className="pt-safe z-30 shrink-0 bg-zinc-50/80 backdrop-blur-xl dark:bg-ink-950/80">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-1.5 px-2 sm:h-16 sm:px-6 lg:px-10">
          {current && (
            <IconButton label="Back" onClick={goHome}>
              <ArrowLeft className="size-5" />
            </IconButton>
          )}
          <button
            onClick={current ? goHome : undefined}
            className={`px-2 ${current ? "hidden lg:block" : ""}`}
            aria-label="VidSum home"
          >
            <Logo />
          </button>
          {current && (
            <p className="min-w-0 flex-1 truncate px-1.5 text-[15px] font-semibold tracking-tight lg:hidden">
              {headerTitle || <span className="shimmer inline-block h-4 w-40 rounded bg-zinc-200 align-middle dark:bg-ink-800" />}
            </p>
          )}
          <div className={current ? "lg:flex-1" : "flex-1"} />
          {installer.canInstall && (
            <button
              onClick={installer.install}
              className="mr-2 hidden h-9 items-center gap-2 rounded-full px-4 text-sm font-medium text-zinc-700 ring-1 ring-zinc-200 transition hover:bg-zinc-100 sm:inline-flex dark:text-zinc-200 dark:ring-ink-700 dark:hover:bg-white/10"
            >
              <Download className="size-4" /> Install app
            </button>
          )}
          <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="size-5" />
          </IconButton>
        </div>
      </header>

      {!online && (
        <div className="flex shrink-0 animate-fade-in items-center justify-center gap-2 bg-zinc-900 px-5 py-2 text-xs font-medium text-white dark:bg-white dark:text-zinc-900" role="status">
          <WifiOff className="size-3.5" /> You're offline. Saved summaries still open; new ones need a connection.
        </div>
      )}

      {!locked && (configError || needsKey) && (
        <div className="mx-auto mt-2 mb-4 flex w-full max-w-3xl shrink-0 items-start gap-2 px-5">
          <div className="flex w-full items-start gap-3 rounded-2xl bg-amber-50 px-5 py-3.5 text-sm text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {configError ? (
              <span>Can't reach the VidSum server. Check your connection, then reload this page.</span>
            ) : (
              <span>
                Add a Gemini API key to start summarizing.{" "}
                <button className="font-semibold underline underline-offset-2" onClick={() => setSettingsOpen(true)}>
                  Open settings
                </button>
              </span>
            )}
          </div>
        </div>
      )}

      {locked ? (
        <main className="min-h-0 flex-1 overflow-y-auto pb-safe">
          <AccessGate onUnlock={unlock} onUseOwnKey={() => setSettingsOpen(true)} />
        </main>
      ) : current && !config ? (
        <main className="min-h-0 flex-1" aria-busy="true" />
      ) : current && config ? (
        <VideoView
          key={current.id}
          videoId={current.id}
          data={current.data}
          loadError={current.error}
          onRetryLoad={() => load(current.id)}
          onBack={goHome}
          config={config}
          settings={effective}
          entry={entry}
          onSaveSummary={saveSummary}
          onSaveChat={saveChat}
          onSaveTranscript={saveTranscript}
        />
      ) : (
        <main className="min-h-0 flex-1 overflow-y-auto">
          <Home error={error} history={saved} onSubmit={submit} onOpen={openFromHistory} onRemove={remove} />
        </main>
      )}

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        config={config}
        settings={settings}
        update={updateSettings}
        historyCount={saved.length}
        onClearHistory={clear}
        installer={installer}
      />
    </div>
  );
}
