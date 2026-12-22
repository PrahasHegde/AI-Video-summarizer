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
  currentTime: number;
  playing: boolean;
};

const PlayerContext = createContext<PlayerApi>({ seek: () => {}, currentTime: 0, playing: false });
export const PlayerProvider = PlayerContext.Provider;
export const usePlayer = () => useContext(PlayerContext);

/** Mounts a YouTube player inside `host` and exposes seek + the current time. */
export function useYouTubePlayer(videoId: string) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const pendingSeek = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;
    const mount = document.createElement("div");
    host.appendChild(mount);
    setReady(false);
    setCurrentTime(0);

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
            setReady(true);
            if (pendingSeek.current !== null) {
              playerRef.current.seekTo(pendingSeek.current, true);
              playerRef.current.playVideo();
              pendingSeek.current = null;
            }
          },
          onStateChange: (e: any) => setPlaying(e.data === 1),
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

  // Poll the playhead while the video plays (the IFrame API has no timeupdate event).
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const t = playerRef.current?.getCurrentTime?.();
      if (typeof t === "number") setCurrentTime(t);
    }, 500);
    return () => clearInterval(id);
  }, [playing]);

  const seek = useCallback(
    (seconds: number) => {
      const p = playerRef.current;
      setCurrentTime(seconds);
      if (!p || !ready) {
        pendingSeek.current = seconds;
        return;
      }
      p.seekTo(seconds, true);
      p.playVideo();
    },
    [ready],
  );

  return { hostRef, seek, currentTime, playing, ready };
}
