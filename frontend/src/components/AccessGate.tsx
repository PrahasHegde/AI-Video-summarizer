import { useState, type FormEvent } from "react";
import { ArrowRight, KeyRound, Loader2, Lock } from "lucide-react";
import { ApiError, checkAccess, setAuth } from "../lib/api";

type Props = { onUnlock: (code: string) => void; onUseOwnKey: () => void };

/** Shown when the server sets APP_ACCESS_CODE and this browser hasn't entered it yet. */
export function AccessGate({ onUnlock, onUseOwnKey }: Props) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const c = code.trim();
    if (!c) return;
    setBusy(true);
    setError(null);
    setAuth({ apiKey: "", accessCode: c });
    try {
      await checkAccess();
      onUnlock(c);
    } catch (err) {
      setAuth({ apiKey: "", accessCode: "" });
      setError(err instanceof ApiError && err.status === 401 ? "That code isn't right." : (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glow flex min-h-full items-center justify-center px-6 py-16">
      <form onSubmit={submit} className="w-full max-w-sm animate-slide-up text-center">
        <div className="brand-gradient mx-auto flex size-14 items-center justify-center rounded-2xl text-white shadow-lg shadow-brand-600/25">
          <Lock className="size-6" />
        </div>
        <h1 className="mt-6 text-3xl font-bold tracking-tight">Enter access code</h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">This VidSum is private. Ask the owner for the code.</p>
        <div className="mt-8 flex items-center gap-2 rounded-full bg-white p-1.5 pl-4 ring-1 ring-zinc-200 focus-within:ring-2 focus-within:ring-brand-500/60 dark:bg-ink-900 dark:ring-ink-700">
          <KeyRound className="size-4 shrink-0 text-zinc-400" />
          <input
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Access code"
            autoFocus
            autoComplete="current-password"
            aria-label="Access code"
            className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none"
          />
          <button
            type="submit"
            disabled={!code.trim() || busy}
            aria-label="Unlock"
            className="brand-gradient flex size-10 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-50"
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowRight className="size-5" />}
          </button>
        </div>
        {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button type="button" onClick={onUseOwnKey} className="mt-8 text-sm font-medium text-zinc-500 underline underline-offset-2 hover:text-zinc-800 dark:hover:text-zinc-200">
          Or use your own Gemini API key
        </button>
      </form>
    </div>
  );
}
