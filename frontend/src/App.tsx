import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Settings2 } from "lucide-react";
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
import { findYouTubeLink } from "./lib/format";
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

function Logo() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <img src="/icon.svg" alt="" className="size-7 rounded-lg" />
      <span className="text-[17px]">VidSum</span>
    </span>
  );
}

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [configError, setConfigError] = useState(false);
  const [settings, updateSettings] = useSettings();
  const { history: saved, upsert, patch, remove, clear } = useHistory();
  const [video, setVideo] = useState<VideoData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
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

  const open = useCallback(
    async (link: string, push = true) => {
      loadCtrl.current?.abort();
      const ctrl = new AbortController();
      loadCtrl.current = ctrl;
      setLoading(true);
      setError(null);
      try {
        let v = await getVideo(link, ctrl.signal);
        // No captions? Reuse the transcript Gemini generated last time, if we saved one.
        const cachedAi = savedRef.current.find((h) => h.video_id === v.video_id)?.aiSegments;
        if (!v.segments.length && cachedAi?.length) {
          const last = cachedAi[cachedAi.length - 1];
          v = { ...v, segments: cachedAi, transcript_source: "ai", duration: last.start + last.duration };
        }
        setVideo(v);
        upsert(v);
        const target = `/?v=${v.video_id}`;
        if (push && location.pathname + location.search !== target) window.history.pushState({ vidsum: true }, "", target);
        else window.history.replaceState(window.history.state, "", target);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        if (e instanceof ApiError && e.status === 401 && /access code/i.test(e.message)) {
          updateSettings({ accessCode: "" }); // wrong or missing code: show the gate again
          pendingLink.current = link;
          return; // keep the URL so the video opens right after unlocking
        }
        setError(e instanceof ApiError ? e.message : "Something went wrong loading that video.");
        setVideo(null);
        if (!push) window.history.replaceState({}, "", "/");
      } finally {
        if (loadCtrl.current === ctrl) setLoading(false);
      }
    },
    [upsert, updateSettings],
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
        setLoading(false);
        setVideo(null);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);

  useEffect(() => {
    document.title = video ? `${video.title} · VidSum` : "VidSum: AI video summaries";
  }, [video]);

  const goHome = () => {
    if (window.history.state?.vidsum && video) window.history.back();
    else {
      window.history.pushState({}, "", "/");
      setVideo(null);
    }
    setError(null);
  };

  const entry = useMemo(() => saved.find((h) => h.video_id === video?.video_id), [saved, video]);
  const effective = useMemo(
    () => ({ ...settings, model: settings.model || config?.default_model || "" }),
    [settings, config],
  );

  const videoId = video?.video_id;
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

  const needsKey = config && !config.has_server_key && !settings.apiKey;
  const locked = !!config?.requires_access_code && !settings.accessCode && !settings.apiKey;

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
        <div className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden">
          <div className="brand-gradient h-full w-1/3 animate-[loading_1.1s_ease-in-out_infinite]" />
        </div>
      )}

      <header className="pt-safe z-30 shrink-0 bg-zinc-50/80 backdrop-blur-xl dark:bg-ink-950/80">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-1 px-2 sm:px-4 lg:px-6">
          {video ? (
            <IconButton label="Back" onClick={goHome}>
              <ArrowLeft className="size-5" />
            </IconButton>
          ) : null}
          <button onClick={video ? goHome : undefined} className="px-1.5" aria-label="VidSum home">
            <Logo />
          </button>
          <div className="flex-1" />
          <IconButton label="Settings" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="size-5" />
          </IconButton>
        </div>
      </header>

      {!locked && (configError || needsKey) && (
        <div className="mx-auto mb-2 flex w-full max-w-3xl shrink-0 items-start gap-2 px-4">
          <div className="flex w-full items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {configError ? (
              <span>Can't reach the VidSum server. Start the backend, then reload this page.</span>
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
      ) : video && config ? (
        <VideoView
          key={video.video_id}
          video={video}
          config={config}
          settings={effective}
          entry={entry}
          onSaveSummary={saveSummary}
          onSaveChat={saveChat}
          onSaveTranscript={saveTranscript}
        />
      ) : (
        <main className="min-h-0 flex-1 overflow-y-auto pb-safe">
          <Home
            loading={loading}
            error={error}
            history={saved}
            onSubmit={(u) => open(u)}
            onOpen={(h: HistoryEntry) => open(h.video_id)}
            onRemove={remove}
          />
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
      />
    </div>
  );
}
