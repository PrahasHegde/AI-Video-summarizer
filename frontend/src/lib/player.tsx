import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<any> | null = null;

function loadYouTubeApi(): Promise<any> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    document.head.appendChild(s);
  });
  return apiPromise;
}

export type PlayerApi = {
  seek: (seconds: number) => void;
  seekBy: (delta: number) => void;
  togglePlay: () => void;
  currentTime: number;
  duration: number;
  playing: boolean;
};

const noop = () => {};
const PlayerContext = createContext<PlayerApi>({
  seek: noop,
  seekBy: noop,
  togglePlay: noop,
  currentTime: 0,
  duration: 0,
  playing: false,
});
export const PlayerProvider = PlayerContext.Provider;
export const usePlayer = () => useContext(PlayerContext);

/** Mounts a YouTube player inside `hostRef` and exposes playback controls and state. */
export function useYouTubePlayer(videoId: string) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const readyRef = useRef(false);
  const pendingSeek = useRef<number | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;
    const mount = document.createElement("div");
    host.appendChild(mount);
    readyRef.current = false;
    setCurrentTime(0);
    setDuration(0);

    loadYouTubeApi().then((YT) => {
      if (cancelled) return;
      playerRef.current = new YT.Player(mount, {
        videoId,
        width: "100%",
        height: "100%",
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => {
            if (cancelled) return;
            readyRef.current = true;
            const d = playerRef.current.getDuration?.();
            if (d) setDuration(d);
            if (pendingSeek.current !== null) {
              playerRef.current.seekTo(pendingSeek.current, true);
              playerRef.current.playVideo();
              pendingSeek.current = null;
            }
          },
          onStateChange: (e: any) => {
            setPlaying(e.data === 1);
            const p = playerRef.current;
            const d = p?.getDuration?.();
            if (d) setDuration(d);
            const t = p?.getCurrentTime?.();
            if (typeof t === "number") setCurrentTime(t);
          },
        },
      });
    });

    return () => {
      cancelled = true;
      try {
        playerRef.current?.destroy();
      } catch {
        /* ignore */
      }
      playerRef.current = null;
      host.innerHTML = "";
    };
  }, [videoId]);

  // The IFrame API has no timeupdate event, so poll the playhead while playing.
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const t = playerRef.current?.getCurrentTime?.();
      if (typeof t === "number") setCurrentTime(t);
    }, 400);
    return () => clearInterval(id);
  }, [playing]);

  const seek = useCallback((seconds: number) => {
    const p = playerRef.current;
    const t = Math.max(0, seconds);
    setCurrentTime(t);
    if (!p || !readyRef.current) {
      pendingSeek.current = t;
      return;
    }
    p.seekTo(t, true);
    p.playVideo();
  }, []);

  const seekBy = useCallback(
    (delta: number) => {
      const now = playerRef.current?.getCurrentTime?.() ?? 0;
      seek(now + delta);
    },
    [seek],
  );

  const togglePlay = useCallback(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (p.getPlayerState?.() === 1) p.pauseVideo();
    else p.playVideo();
  }, []);

  return { hostRef, seek, seekBy, togglePlay, currentTime, duration, playing };
}
