import { AlertCircle, Eye, RotateCcw } from "lucide-react";
import { fmtTime } from "../lib/format";

type Props = { note: string; progress: number; error?: string; onRetry: () => void };

/** Shown in place of Summary/Chat while Gemini watches a video that has no usable captions. */
export function TranscribingCard({ note, progress, error, onRetry }: Props) {
  if (error)
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
          <AlertCircle className="size-6" />
        </div>
        <h3 className="mt-3 font-semibold">Couldn't transcribe this video</h3>
        <p className="mt-1 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">{error}</p>
        <button
          onClick={onRetry}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-zinc-900 px-5 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900"
        >
          <RotateCcw className="size-4" /> Try again
        </button>
      </div>
    );

  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center" aria-live="polite">
      <div className="brand-gradient relative flex size-14 items-center justify-center rounded-2xl text-white shadow-lg shadow-brand-600/25">
        <Eye className="size-7 animate-pulse" />
      </div>
      <h3 className="mt-5 text-lg font-semibold tracking-tight">Gemini is watching the video</h3>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
        {note ? `${note} ` : ""}VidSum is writing a transcript with AI instead. Long videos can take a minute or two;
        this only happens once per video.
      </p>
      <div className="mt-7 h-1.5 w-48 overflow-hidden rounded-full bg-zinc-200 dark:bg-ink-800">
        <div className="brand-gradient h-full w-1/3 animate-[loading_1.1s_ease-in-out_infinite]" />
      </div>
      <p className="mt-2 text-xs text-zinc-500 tabular-nums">
        {progress > 0 ? `Transcribed up to ${fmtTime(progress)}` : "Loading the video…"}
      </p>
    </div>
  );
}
